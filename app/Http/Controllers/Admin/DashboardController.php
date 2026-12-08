<?php

namespace App\Http\Controllers\Admin;

use App\Enums\Gender;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\MadingPost;
use App\Models\PassusPhoto;
use App\Models\Room;
use App\Models\SatriaBadge;
use App\Models\SpacePresence;
use App\Models\Trophy;
use App\Models\User;
use App\Services\UserSpreadsheetImporter;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DashboardController extends Controller
{
    public function index(): Response
    {
        $rooms = Room::query()->orderBy('id')->get()->map(function (Room $room): array {
            $activeCount = SpacePresence::query()
                ->where('room_slug', $room->slug)
                ->where('last_seen_at', '>=', now()->subMinutes(5))
                ->count();

            return [
                'id' => $room->id,
                'slug' => $room->slug,
                'name' => $room->name,
                'layout_type' => $room->layout_type,
                'capacity' => $room->capacity,
                'door_locked' => $room->door_locked,
                'is_active' => $room->is_active,
                'active_count' => $activeCount,
            ];
        });

        $users = User::query()
            ->orderByDesc('activation_requested_at')
            ->orderBy('role')
            ->orderBy('name')
            ->get(['id', 'name', 'username', 'gender', 'email', 'role', 'is_active', 'activation_requested_at', 'activation_note', 'avatar_color', 'created_at'])
            ->map(fn (User $u): array => [
                'id' => $u->id,
                'name' => $u->name,
                'username' => $u->username,
                'gender' => $u->gender?->value ?? 'L',
                'email' => $u->email,
                'role' => $u->role->value,
                'is_active' => $u->is_active,
                'activation_requested_at' => $u->activation_requested_at?->diffForHumans(),
                'activation_note' => $u->activation_note,
                'avatar_color' => $u->avatar_color,
            ]);

        return Inertia::render('Admin/Dashboard', [
            'stats' => [
                'total_rooms' => Room::query()->count(),
                'total_capacity' => (int) Room::query()->sum('capacity'),
                'total_guru' => User::query()->where('role', UserRole::Guru)->count(),
                'total_siswa' => User::query()->where('role', UserRole::Siswa)->count(),
                'pending_activations' => User::query()->where('is_active', false)->whereNotNull('activation_requested_at')->count(),
            ],
            'rooms' => $rooms,
            'users' => $users,
            'trophies' => Trophy::query()->orderByDesc('year')->orderByDesc('id')->get(),
            'passusPhotos' => PassusPhoto::query()->orderByDesc('id')->get(),
            'madingPosts' => MadingPost::query()->orderByDesc('id')->get(),
            'satriaBadges' => SatriaBadge::query()->orderBy('id')->get(),
        ]);
    }

    public function storeUser(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'username' => ['required', 'string', 'max:60', 'alpha_dash', 'unique:users,username'],
            'gender' => ['required', Rule::enum(Gender::class)],
            'email' => ['nullable', 'email', 'max:160', 'unique:users,email'],
            'password' => ['nullable', 'string', 'min:4'],
            'role' => ['required', Rule::enum(UserRole::class)],
            'is_active' => ['sometimes', 'boolean'],
            'avatar_color' => ['nullable', 'string', 'max:20'],
        ]);

        $username = strtolower(trim($validated['username']));
        $password = filled($validated['password'] ?? null) ? $validated['password'] : $username;

        User::query()->create([
            'name' => $validated['name'],
            'username' => $username,
            'gender' => $validated['gender'],
            'email' => $validated['email'] ?? null,
            'password' => Hash::make($password),
            'role' => $validated['role'],
            'is_active' => (bool) ($validated['is_active'] ?? true),
            'avatar_color' => ($validated['avatar_color'] ?? null)
                ?: ($validated['role'] === 'guru' ? '#021A54' : ($validated['gender'] === 'P' ? '#FF85BB' : '#3B82F6')),
        ]);

        return back()->with('success', 'Pengguna baru berhasil ditambahkan.');
    }

    public function importUsers(Request $request, UserSpreadsheetImporter $importer): RedirectResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:xlsx,csv,txt', 'max:5120'],
        ]);

        $result = $importer->import($request->file('file'));

        return back()->with(
            'success',
            "Import selesai: {$result['created']} baru, {$result['updated']} diperbarui, {$result['skipped']} dilewati (password = username)."
        );
    }

    public function downloadTemplate(): StreamedResponse
    {
        return response()->streamDownload(function (): void {
            $out = fopen('php://output', 'wb');
            fputcsv($out, ['nama', 'username', 'jenis_kelamin', 'role', 'status']);
            fputcsv($out, ['Ahmad Fauzi', 'ahmad_7a', 'L', 'siswa', 'aktif']);
            fputcsv($out, ['Siti Aisyah', 'siti_7a', 'P', 'siswa', 'aktif']);
            fputcsv($out, ['Pak Rahmat', 'pak_rahmat', 'L', 'guru', 'nonaktif']);
            fclose($out);
        }, 'template-import-user.csv', [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    public function toggleUserActive(Request $request, User $user): RedirectResponse
    {
        if ($request->user()->id === $user->id) {
            return back()->with('error', 'Tidak dapat menonaktifkan akun sendiri.');
        }

        $nextActive = ! $user->is_active;
        $user->update([
            'is_active' => $nextActive,
            'activation_requested_at' => $nextActive ? null : $user->activation_requested_at,
            'activation_note' => $nextActive ? null : $user->activation_note,
        ]);
        $statusLabel = $user->is_active ? 'diaktifkan' : 'dinonaktifkan';

        return back()->with('success', "Akun {$user->name} berhasil {$statusLabel}.");
    }

    public function activateAllUsers(): RedirectResponse
    {
        $updated = User::query()
            ->where('is_active', false)
            ->update([
                'is_active' => true,
                'activation_requested_at' => null,
                'activation_note' => null,
            ]);

        if ($updated === 0) {
            return back()->with('success', 'Semua akun sudah berstatus aktif.');
        }

        return back()->with('success', "{$updated} akun berhasil diaktifkan semua.");
    }

    public function destroyUser(Request $request, User $user): RedirectResponse
    {
        if ($request->user()->id === $user->id) {
            return back()->with('error', 'Tidak dapat menghapus akun sendiri.');
        }

        $user->delete();

        return back()->with('success', 'Pengguna berhasil dihapus.');
    }

    public function toggleRoomLock(Room $room): RedirectResponse
    {
        $room->update(['door_locked' => ! $room->door_locked]);
        Cache::forget('space_rooms_base');

        return back()->with('success', "Status pintu {$room->name} diperbarui.");
    }

    public function bulkRoomLock(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'locked' => ['required', 'boolean'],
        ]);

        $locked = (bool) $validated['locked'];

        $updated = Room::query()
            ->where(function ($query): void {
                $query->where('slug', 'like', 'kelas-%')
                    ->orWhere('slug', 'like', 'lab-%')
                    ->orWhereIn('slug', ['media-center', 'ruang-konseling', 'ruang-passus']);
            })
            ->update(['door_locked' => $locked]);

        Cache::forget('space_rooms_base');

        $label = $locked ? 'ditutup' : 'dibuka';

        return back()->with('success', "{$updated} pintu ruangan berhasil {$label} semua.");
    }

    public function storeTrophy(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:140'],
            'rank' => ['required', 'string', 'max:60'],
            'level' => ['required', 'string', 'max:80'],
            'year' => ['required', 'integer', 'min:1990', 'max:2100'],
            'description' => ['nullable', 'string', 'max:255'],
        ]);

        Trophy::query()->create($validated);

        return back()->with('success', 'Piala prestasi PASSUS berhasil ditambahkan.');
    }

    public function destroyTrophy(Trophy $trophy): RedirectResponse
    {
        $trophy->delete();

        return back()->with('success', 'Data piala berhasil dihapus.');
    }

    public function storePassusPhoto(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:120'],
            'caption' => ['nullable', 'string', 'max:255'],
            'photo' => ['required', 'image', 'max:5120'],
        ]);

        $path = $validated['photo']->store('passus-photos', 'public');

        PassusPhoto::query()->create([
            'title' => $validated['title'],
            'caption' => $validated['caption'] ?? null,
            'image_url' => '/storage/'.ltrim($path, '/'),
        ]);

        return back()->with('success', 'Foto gantungan Ruang PASSUS berhasil diunggah.');
    }

    public function destroyPassusPhoto(PassusPhoto $passusPhoto): RedirectResponse
    {
        if (str_starts_with($passusPhoto->image_url, '/storage/')) {
            $relPath = substr($passusPhoto->image_url, strlen('/storage/'));
            Storage::disk('public')->delete($relPath);
        }

        $passusPhoto->delete();

        return back()->with('success', 'Foto PASSUS berhasil dihapus.');
    }

    public function storeMading(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'title' => ['required', 'string', 'max:140'],
            'content' => ['required', 'string', 'max:2000'],
        ]);

        MadingPost::query()->create([
            'title' => $validated['title'],
            'content' => $validated['content'],
            'author_name' => $request->user()->name,
            'is_published' => true,
        ]);

        return back()->with('success', 'Pengumuman Mading Digital berhasil dipublikasikan.');
    }

    public function destroyMading(MadingPost $madingPost): RedirectResponse
    {
        $madingPost->delete();

        return back()->with('success', 'Pengumuman Mading dihapus.');
    }

    public function storeBadge(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'slug' => ['required', 'string', 'max:50', 'alpha_dash', 'unique:satria_badges,slug'],
            'title' => ['required', 'string', 'max:120'],
            'location_name' => ['required', 'string', 'max:120'],
            'x' => ['required', 'numeric', 'between:-60,60'],
            'z' => ['required', 'numeric', 'between:-60,70'],
            'question' => ['required', 'string', 'max:500'],
            'option_a' => ['required', 'string', 'max:180'],
            'option_b' => ['required', 'string', 'max:180'],
            'option_c' => ['required', 'string', 'max:180'],
            'option_d' => ['required', 'string', 'max:180'],
            'correct_option' => ['required', 'string', 'in:a,b,c,d'],
        ]);

        SatriaBadge::query()->create([
            ...$validated,
            'points' => 100,
        ]);

        return back()->with('success', 'Lencana SATRIA berhasil ditambahkan.');
    }

    public function destroyBadge(SatriaBadge $satriaBadge): RedirectResponse
    {
        $satriaBadge->delete();

        return back()->with('success', 'Lencana SATRIA dihapus.');
    }
}
