<?php

namespace App\Http\Controllers\Space;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\Room;
use App\Models\SpacePresence;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class SpaceController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $clientToken = Str::random(16);

        SpacePresence::query()->updateOrCreate(
            ['user_id' => $user->id],
            [
                'active_client_token' => $clientToken,
                'room_slug' => $user->isGuru() ? 'kelas' : 'yard',
                'x' => $user->isGuru() ? -15 : 0,
                'z' => $user->isGuru() ? -11.5 : 10.5,
                'rot_y' => $user->isGuru() ? 0 : 3.14159,
                'mic_on' => $user->isGuru(),
                'mic_allowed' => $user->isGuru(),
                'last_seen_at' => now(),
            ]
        );

        return Inertia::render('Space/Index', [
            'rooms' => $this->serializeRooms(),
            'participants' => $this->serializeParticipants(),
            'sfuConfigured' => filled(config('services.cloudflare_realtime.app_id')),
            'clientToken' => $clientToken,
        ]);
    }

    public function sync(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'client_token' => ['nullable', 'string', 'max:32'],
            'room_slug' => ['required', 'string', 'in:yard,hall,kelas,media,gazebo,meja-1,meja-2,meja-3,meja-4'],
            'x' => ['required', 'numeric', 'between:-30,30'],
            'z' => ['required', 'numeric', 'between:-20,26'],
            'rot_y' => ['required', 'numeric'],
            'seat_id' => ['nullable', 'integer', 'min:1', 'max:78'],
            'mic_on' => ['required', 'boolean'],
            'hand_raised' => ['required', 'boolean'],
            'chat_message' => ['nullable', 'string', 'max:140'],
            'sfu_session_id' => ['nullable', 'string', 'max:120'],
            'sfu_track_name' => ['nullable', 'string', 'max:120'],
        ]);

        $presence = SpacePresence::query()->firstOrNew(['user_id' => $user->id]);

        if (
            $presence->exists
            && $presence->active_client_token
            && ($validated['client_token'] ?? null) !== null
            && $validated['client_token'] !== $presence->active_client_token
        ) {
            return response()->json([
                'superseded' => true,
                'rooms' => $this->serializeRooms(),
                'participants' => $this->serializeParticipants(),
            ]);
        }

        $presence->fill([
            'room_slug' => $validated['room_slug'],
            'x' => $validated['x'],
            'z' => $validated['z'],
            'rot_y' => $validated['rot_y'],
            'seat_id' => $validated['seat_id'] ?? null,
            'mic_on' => $validated['mic_on'],
            'hand_raised' => $user->isSiswa() ? $validated['hand_raised'] : false,
            'sfu_session_id' => $validated['sfu_session_id'] ?? $presence->sfu_session_id,
            'sfu_track_name' => $validated['sfu_track_name'] ?? $presence->sfu_track_name,
            'last_seen_at' => now(),
        ]);

        if (filled($validated['chat_message'] ?? null)) {
            $presence->chat_message = trim((string) $validated['chat_message']);
            $presence->chat_expires_at = now()->addSeconds(10);
        }

        if ($user->isGuru()) {
            $presence->mic_allowed = true;
        }

        $presence->save();

        return response()->json([
            'rooms' => $this->serializeRooms(),
            'participants' => $this->serializeParticipants(),
        ]);
    }

    public function toggleDoor(Request $request, Room $room): JsonResponse
    {
        if (! $request->user()->isGuru() && ! $request->user()->isAdmin()) {
            abort(403);
        }

        $room->update(['door_locked' => ! $room->door_locked]);

        return response()->json([
            'room' => [
                'slug' => $room->slug,
                'door_locked' => $room->door_locked,
            ],
        ]);
    }

    public function toggleStudentMic(Request $request, User $user): JsonResponse
    {
        if (! $request->user()->isGuru() && ! $request->user()->isAdmin()) {
            abort(403);
        }

        if ($user->role !== UserRole::Siswa) {
            return response()->json(['message' => 'Hanya siswa yang dapat diatur izin mic-nya.'], 422);
        }

        $presence = SpacePresence::query()->firstOrCreate(['user_id' => $user->id]);
        $nextAllowed = ! $presence->mic_allowed;

        $presence->update([
            'mic_allowed' => $nextAllowed,
            'mic_on' => $nextAllowed,
            'hand_raised' => false,
        ]);

        return response()->json([
            'user_id' => $user->id,
            'mic_allowed' => $nextAllowed,
        ]);
    }

    public function sendChat(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:140'],
        ]);

        $message = trim($validated['message']);
        $expiresAt = now()->addSeconds(10);

        SpacePresence::query()->updateOrCreate(
            ['user_id' => $request->user()->id],
            [
                'chat_message' => $message,
                'chat_expires_at' => $expiresAt,
                'last_seen_at' => now(),
            ]
        );

        return response()->json([
            'chat_message' => $message,
            'chat_expires_at' => $expiresAt->toIso8601String(),
        ]);
    }

    /**
     * @return array<string, array<string, mixed>>
     */
    private function serializeRooms(): array
    {
        return Room::query()
            ->where('is_active', true)
            ->get()
            ->mapWithKeys(fn (Room $room): array => [
                $room->slug => [
                    'id' => $room->id,
                    'slug' => $room->slug,
                    'name' => $room->name,
                    'layout_type' => $room->layout_type,
                    'capacity' => $room->capacity,
                    'door_locked' => $room->door_locked,
                ],
            ])
            ->all();
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function serializeParticipants(): array
    {
        return SpacePresence::query()
            ->with('user:id,name,gender,role,avatar_color')
            ->where('last_seen_at', '>=', now()->subMinutes(5))
            ->get()
            ->filter(fn (SpacePresence $p): bool => $p->user !== null)
            ->map(fn (SpacePresence $p): array => [
                'user_id' => $p->user_id,
                'name' => $p->user->name,
                'gender' => $p->user->gender?->value ?? 'L',
                'role' => $p->user->role->value,
                'color' => $p->user->avatar_color,
                'room_slug' => $p->room_slug,
                'x' => $p->x,
                'z' => $p->z,
                'rot_y' => $p->rot_y,
                'seat_id' => $p->seat_id,
                'mic_on' => $p->mic_on,
                'mic_allowed' => $p->mic_allowed,
                'hand_raised' => $p->hand_raised,
                'chat_message' => ($p->chat_expires_at && $p->chat_expires_at->isFuture()) ? $p->chat_message : null,
                'sfu_session_id' => $p->sfu_session_id,
                'sfu_track_name' => $p->sfu_track_name,
            ])
            ->values()
            ->all();
    }
}
