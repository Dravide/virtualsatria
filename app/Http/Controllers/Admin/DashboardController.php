<?php

namespace App\Http\Controllers\Admin;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\Room;
use App\Models\SpacePresence;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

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
            ->orderBy('role')
            ->orderBy('name')
            ->get(['id', 'name', 'username', 'email', 'role', 'avatar_color', 'created_at']);

        return Inertia::render('Admin/Dashboard', [
            'stats' => [
                'total_rooms' => Room::query()->count(),
                'total_capacity' => (int) Room::query()->sum('capacity'),
                'total_guru' => User::query()->where('role', UserRole::Guru)->count(),
                'total_siswa' => User::query()->where('role', UserRole::Siswa)->count(),
            ],
            'rooms' => $rooms,
            'users' => $users,
        ]);
    }

    public function storeUser(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'username' => ['required', 'string', 'max:60', 'alpha_dash', 'unique:users,username'],
            'email' => ['nullable', 'email', 'max:160', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6'],
            'role' => ['required', Rule::enum(UserRole::class)],
            'avatar_color' => ['nullable', 'string', 'max:20'],
        ]);

        User::query()->create([
            'name' => $validated['name'],
            'username' => strtolower(trim($validated['username'])),
            'email' => $validated['email'] ?? null,
            'password' => Hash::make($validated['password']),
            'role' => $validated['role'],
            'avatar_color' => ($validated['avatar_color'] ?? null) ?: ($validated['role'] === 'guru' ? '#021A54' : '#FF85BB'),
        ]);

        return back()->with('success', 'Pengguna baru berhasil ditambahkan.');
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

        return back()->with('success', "Status pintu {$room->name} diperbarui.");
    }
}
