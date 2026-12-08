<?php

namespace App\Http\Controllers\Space;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\BadgeClaim;
use App\Models\Curhat;
use App\Models\GameScore;
use App\Models\MadingPost;
use App\Models\PassusPhoto;
use App\Models\Room;
use App\Models\SatriaBadge;
use App\Models\SpacePresence;
use App\Models\Trophy;
use App\Models\User;
use App\Models\Wish;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class SpaceController extends Controller
{
    public function index(Request $request): Response
    {
        $user = $request->user();
        $clientToken = Str::random(16);

        $spawnRoom = $user->isGuru() ? 'panggung' : 'lapangan';
        $spawnX = $user->isGuru() ? 5.0 : -34.0;
        $spawnZ = $user->isGuru() ? 3.0 : 7.0;
        $spawnRot = $user->isGuru() ? -1.57 : 3.14159;

        SpacePresence::query()->updateOrCreate(
            ['user_id' => $user->id],
            [
                'active_client_token' => $clientToken,
                'room_slug' => $spawnRoom,
                'x' => $spawnX,
                'z' => $spawnZ,
                'rot_y' => $spawnRot,
                'mic_on' => $user->isGuru(),
                'mic_allowed' => $user->isGuru(),
                'last_seen_at' => now(),
            ]
        );

        $this->cacheClientIdentity($user, $clientToken);
        $this->registerActiveUid($user->id);
        $nowMs = (int) round(microtime(true) * 1000);
        Cache::put("space_p:{$user->id}", [
            'user_id' => $user->id,
            'name' => $user->name,
            'gender' => $user->gender?->value ?? 'L',
            'role' => $user->role->value,
            'color' => $user->avatar_color,
            'accessory' => $user->accessory ?? 'none',
            'room_slug' => $spawnRoom,
            'x' => $spawnX,
            'z' => $spawnZ,
            'vx' => 0.0,
            'vz' => 0.0,
            'rot_y' => $spawnRot,
            'seat_id' => null,
            'mic_on' => $user->isGuru(),
            'mic_allowed' => $user->isGuru(),
            'hand_raised' => false,
            'chat_message' => null,
            'chat_expires_ms' => 0,
            'emoji_reaction' => null,
            'emoji_expires_ms' => 0,
            'sfu_session_id' => null,
            'sfu_track_name' => null,
            'last_seen_ms' => $nowMs,
            'last_db_flush_ms' => $nowMs,
        ], 300);

        return Inertia::render('Space/Index', [
            'rooms' => $this->serializeRooms(),
            'participants' => $this->serializeParticipants(),
            'sfuConfigured' => filled(config('services.cloudflare_realtime.app_id')),
            'clientToken' => $clientToken,
            'trophies' => Trophy::query()->orderByDesc('year')->orderByDesc('id')->get(),
            'passusPhotos' => PassusPhoto::query()->orderByDesc('id')->get(),
            'madingPosts' => MadingPost::query()->where('is_published', true)->orderByDesc('id')->get(),
            'activeSummon' => Cache::get('space_summon'),
            'satriaBadges' => SatriaBadge::query()
                ->orderBy('id')
                ->get(['id', 'slug', 'title', 'location_name', 'x', 'z', 'question', 'option_a', 'option_b', 'option_c', 'option_d', 'points']),
            'claimedBadgeIds' => BadgeClaim::query()
                ->where('user_id', $user->id)
                ->pluck('satria_badge_id')
                ->values()
                ->all(),
            'badgeLeaderboard' => $this->serializeBadgeLeaderboard(),
            'basketLeaderboard' => $this->serializeBasketLeaderboard(),
            'wishes' => Wish::query()->orderByDesc('id')->limit(30)->get(),
            'curhats' => ($user->isGuru() || $user->isAdmin())
                ? Curhat::query()->orderByDesc('id')->limit(40)->get()
                : [],
            'environment' => $this->getEnvironment(),
            'photoCountdown' => Cache::get('space_photo_countdown'),
        ]);
    }

    public function sync(Request $request): JsonResponse
    {
        $user = $request->user();

        $validated = $request->validate([
            'client_token' => ['nullable', 'string', 'max:32'],
            'room_slug' => ['required', 'string', 'max:60', 'alpha_dash'],
            'x' => ['required', 'numeric', 'between:-70,70'],
            'z' => ['required', 'numeric', 'between:-70,80'],
            'vx' => ['nullable', 'numeric', 'between:-30,30'],
            'vz' => ['nullable', 'numeric', 'between:-30,30'],
            'rot_y' => ['required', 'numeric'],
            'seat_id' => ['nullable', 'integer', 'min:1', 'max:2000'],
            'mic_on' => ['required', 'boolean'],
            'hand_raised' => ['required', 'boolean'],
            'chat_message' => ['nullable', 'string', 'max:140'],
            'emoji_reaction' => ['nullable', 'string', 'max:16'],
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
            'sfu_session_id' => $validated['sfu_session_id'] ?? null,
            'sfu_track_name' => $validated['sfu_track_name'] ?? null,
            'last_seen_at' => now(),
        ]);

        if (filled($validated['chat_message'] ?? null)) {
            $presence->chat_message = trim((string) $validated['chat_message']);
            $presence->chat_expires_at = now()->addSeconds(10);
        }

        if (filled($validated['emoji_reaction'] ?? null)) {
            $presence->emoji_reaction = trim((string) $validated['emoji_reaction']);
            $presence->emoji_expires_at = now()->addSeconds(4);
        }

        if ($user->isGuru()) {
            $presence->mic_allowed = true;
        }

        $presence->save();

        $nowMs = (int) round(microtime(true) * 1000);
        $this->registerActiveUid($user->id);
        Cache::put("space_p:{$user->id}", [
            'user_id' => $user->id,
            'name' => $user->name,
            'gender' => $user->gender?->value ?? 'L',
            'role' => $user->role->value,
            'color' => $user->avatar_color,
            'accessory' => $user->accessory ?? 'none',
            'room_slug' => $presence->room_slug,
            'x' => (float) $presence->x,
            'z' => (float) $presence->z,
            'vx' => (float) ($validated['vx'] ?? 0),
            'vz' => (float) ($validated['vz'] ?? 0),
            'rot_y' => (float) $presence->rot_y,
            'seat_id' => $presence->seat_id,
            'mic_on' => (bool) $presence->mic_on,
            'mic_allowed' => (bool) $presence->mic_allowed,
            'hand_raised' => (bool) $presence->hand_raised,
            'chat_message' => ($presence->chat_expires_at && $presence->chat_expires_at->isFuture()) ? $presence->chat_message : null,
            'chat_expires_ms' => $presence->chat_expires_at ? $presence->chat_expires_at->getTimestampMs() : 0,
            'emoji_reaction' => ($presence->emoji_expires_at && $presence->emoji_expires_at->isFuture()) ? $presence->emoji_reaction : null,
            'emoji_expires_ms' => $presence->emoji_expires_at ? $presence->emoji_expires_at->getTimestampMs() : 0,
            'sfu_session_id' => $presence->sfu_session_id,
            'sfu_track_name' => $presence->sfu_track_name,
            'last_seen_ms' => $nowMs,
            'last_db_flush_ms' => $nowMs,
        ], 300);

        return response()->json([
            'rooms' => $this->serializeRooms(),
            'participants' => $this->serializeParticipants(),
            'active_summon' => Cache::get('space_summon'),
            'environment' => $this->getEnvironment(),
            'photo_countdown' => Cache::get('space_photo_countdown'),
        ]);
    }

    /**
     * Stateless high-frequency movement & audio pulse (bypasses session locking and throttles SQL writes).
     */
    public function pulse(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'user_id' => ['required', 'integer', 'min:1'],
            'client_token' => ['required', 'string', 'min:8', 'max:32'],
            'rooms_ver' => ['nullable', 'string', 'max:40'],
            'room_slug' => ['required', 'string', 'max:60', 'alpha_dash'],
            'x' => ['required', 'numeric', 'between:-70,70'],
            'z' => ['required', 'numeric', 'between:-70,80'],
            'vx' => ['nullable', 'numeric', 'between:-30,30'],
            'vz' => ['nullable', 'numeric', 'between:-30,30'],
            'rot_y' => ['required', 'numeric'],
            'seat_id' => ['nullable', 'integer', 'min:1', 'max:2000'],
            'mic_on' => ['required', 'boolean'],
            'hand_raised' => ['required', 'boolean'],
            'chat_message' => ['nullable', 'string', 'max:140'],
            'emoji_reaction' => ['nullable', 'string', 'max:16'],
            'sfu_session_id' => ['nullable', 'string', 'max:120'],
            'sfu_track_name' => ['nullable', 'string', 'max:120'],
        ]);

        $userId = (int) $validated['user_id'];
        $meta = Cache::get("space_client:{$userId}");

        if (! is_array($meta)) {
            $dbPresence = SpacePresence::query()->with('user')->where('user_id', $userId)->first();
            if (! $dbPresence || ! $dbPresence->user || ! $dbPresence->user->is_active || ! $dbPresence->active_client_token) {
                return response()->json(['message' => 'Unauthenticated'], 401);
            }
            $meta = $this->cacheClientIdentity($dbPresence->user, $dbPresence->active_client_token);
        }

        if (! hash_equals((string) ($meta['token'] ?? ''), (string) $validated['client_token'])) {
            return response()->json([
                'superseded' => true,
            ]);
        }

        $nowMs = (int) round(microtime(true) * 1000);
        $prev = Cache::get("space_p:{$userId}");
        if (! is_array($prev)) {
            $dbP = SpacePresence::query()->where('user_id', $userId)->first();
            $prev = [
                'mic_allowed' => $meta['role'] === UserRole::Guru->value || ($dbP?->mic_allowed ?? false),
                'chat_message' => ($dbP?->chat_expires_at && $dbP->chat_expires_at->isFuture()) ? $dbP->chat_message : null,
                'chat_expires_ms' => $dbP?->chat_expires_at ? $dbP->chat_expires_at->getTimestampMs() : 0,
                'emoji_reaction' => ($dbP?->emoji_expires_at && $dbP->emoji_expires_at->isFuture()) ? $dbP->emoji_reaction : null,
                'emoji_expires_ms' => $dbP?->emoji_expires_at ? $dbP->emoji_expires_at->getTimestampMs() : 0,
                'last_db_flush_ms' => 0,
            ];
        }

        $isSiswa = ($meta['role'] ?? 'siswa') === UserRole::Siswa->value;
        $isGuru = ($meta['role'] ?? '') === UserRole::Guru->value;
        $micAllowed = $isGuru ? true : (bool) ($prev['mic_allowed'] ?? false);

        $chatMessage = ($prev['chat_expires_ms'] ?? 0) > $nowMs ? ($prev['chat_message'] ?? null) : null;
        $chatExpiresMs = ($prev['chat_expires_ms'] ?? 0) > $nowMs ? (int) $prev['chat_expires_ms'] : 0;
        $hasNewChat = filled($validated['chat_message'] ?? null);
        if ($hasNewChat) {
            $chatMessage = trim((string) $validated['chat_message']);
            $chatExpiresMs = $nowMs + 10000;
        }

        $emojiReaction = ($prev['emoji_expires_ms'] ?? 0) > $nowMs ? ($prev['emoji_reaction'] ?? null) : null;
        $emojiExpiresMs = ($prev['emoji_expires_ms'] ?? 0) > $nowMs ? (int) $prev['emoji_expires_ms'] : 0;
        $hasNewEmoji = filled($validated['emoji_reaction'] ?? null);
        if ($hasNewEmoji) {
            $emojiReaction = trim((string) $validated['emoji_reaction']);
            $emojiExpiresMs = $nowMs + 4000;
        }

        $nextEntry = [
            'user_id' => $userId,
            'name' => $meta['name'],
            'gender' => $meta['gender'],
            'role' => $meta['role'],
            'color' => $meta['color'],
            'accessory' => $meta['accessory'],
            'room_slug' => $validated['room_slug'],
            'x' => (float) $validated['x'],
            'z' => (float) $validated['z'],
            'vx' => (float) ($validated['vx'] ?? 0),
            'vz' => (float) ($validated['vz'] ?? 0),
            'rot_y' => (float) $validated['rot_y'],
            'seat_id' => $validated['seat_id'] ?? null,
            'mic_on' => (bool) $validated['mic_on'],
            'mic_allowed' => $micAllowed,
            'hand_raised' => $isSiswa ? (bool) $validated['hand_raised'] : false,
            'chat_message' => $chatMessage,
            'chat_expires_ms' => $chatExpiresMs,
            'emoji_reaction' => $emojiReaction,
            'emoji_expires_ms' => $emojiExpiresMs,
            'sfu_session_id' => $validated['sfu_session_id'] ?? null,
            'sfu_track_name' => $validated['sfu_track_name'] ?? null,
            'last_seen_ms' => $nowMs,
            'last_db_flush_ms' => (int) ($prev['last_db_flush_ms'] ?? 0),
        ];

        $importantChanged = $hasNewChat
            || $hasNewEmoji
            || ($prev['room_slug'] ?? null) !== $nextEntry['room_slug']
            || ($prev['seat_id'] ?? null) !== $nextEntry['seat_id']
            || ($prev['mic_on'] ?? null) !== $nextEntry['mic_on']
            || ($prev['hand_raised'] ?? null) !== $nextEntry['hand_raised']
            || ($prev['sfu_track_name'] ?? null) !== $nextEntry['sfu_track_name'];

        if ($importantChanged || ($nowMs - $nextEntry['last_db_flush_ms']) >= 5000) {
            $nextEntry['last_db_flush_ms'] = $nowMs;
            $dbUpdate = [
                'room_slug' => $nextEntry['room_slug'],
                'x' => $nextEntry['x'],
                'z' => $nextEntry['z'],
                'rot_y' => $nextEntry['rot_y'],
                'seat_id' => $nextEntry['seat_id'],
                'mic_on' => $nextEntry['mic_on'],
                'hand_raised' => $nextEntry['hand_raised'],
                'sfu_session_id' => $nextEntry['sfu_session_id'],
                'sfu_track_name' => $nextEntry['sfu_track_name'],
                'last_seen_at' => now(),
            ];
            if ($hasNewChat) {
                $dbUpdate['chat_message'] = $chatMessage;
                $dbUpdate['chat_expires_at'] = now()->addSeconds(10);
            }
            if ($hasNewEmoji) {
                $dbUpdate['emoji_reaction'] = $emojiReaction;
                $dbUpdate['emoji_expires_at'] = now()->addSeconds(4);
            }
            SpacePresence::query()->updateOrCreate(['user_id' => $userId], $dbUpdate);
        }

        $this->registerActiveUid($userId);
        Cache::put("space_p:{$userId}", $nextEntry, 300);

        $roomsBundle = $this->getBaseRoomsBundle();
        $clientVer = $validated['rooms_ver'] ?? null;
        $sendRooms = ($clientVer === null || $clientVer !== $roomsBundle['ver'])
            ? $this->formatRoomsForRole($roomsBundle['rooms'], $isSiswa, $userId)
            : null;

        return response()->json([
            'rooms_ver' => $roomsBundle['ver'],
            'rooms' => $sendRooms,
            'participants' => $this->serializeParticipants(),
            'active_summon' => Cache::get('space_summon'),
            'environment' => $this->getEnvironment(),
            'photo_countdown' => Cache::get('space_photo_countdown'),
        ]);
    }

    public function updateEnvironment(Request $request): JsonResponse
    {
        if (! $request->user()->isGuru() && ! $request->user()->isAdmin()) {
            abort(403);
        }

        $validated = $request->validate([
            'time_mode' => ['required', 'string', 'in:auto,pagi,siang,sore,malam'],
            'weather' => ['required', 'string', 'in:auto,cerah,kabut'],
            'campfire' => ['required', 'boolean'],
        ]);

        $env = [
            'time_mode' => $validated['time_mode'],
            'weather' => $validated['weather'],
            'campfire' => (bool) $validated['campfire'],
            'updated_at' => now()->toIso8601String(),
        ];

        Cache::put('space_environment', $env, 86400);

        return response()->json(['environment' => $env]);
    }

    public function storeWish(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:240'],
            'color' => ['nullable', 'string', 'max:20'],
        ]);

        $wish = Wish::query()->create([
            'user_id' => $request->user()->id,
            'author_name' => $request->user()->name,
            'message' => trim($validated['message']),
            'color' => $validated['color'] ?? '#F59E0B',
        ]);

        return response()->json([
            'wish' => $wish,
            'wishes' => Wish::query()->orderByDesc('id')->limit(30)->get(),
        ]);
    }

    public function listCurhats(Request $request): JsonResponse
    {
        if (! $request->user()->isGuru() && ! $request->user()->isAdmin()) {
            abort(403);
        }

        return response()->json([
            'curhats' => Curhat::query()->orderByDesc('id')->limit(40)->get(),
        ]);
    }

    public function storeCurhat(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'subject' => ['required', 'string', 'max:120'],
            'message' => ['required', 'string', 'max:1500'],
            'is_anonymous' => ['nullable', 'boolean'],
        ]);

        $isAnon = (bool) ($validated['is_anonymous'] ?? false);

        Curhat::query()->create([
            'user_id' => $request->user()->id,
            'sender_name' => $isAnon ? 'Siswa Anonim' : $request->user()->name,
            'is_anonymous' => $isAnon,
            'subject' => trim($validated['subject']),
            'message' => trim($validated['message']),
            'is_read' => false,
        ]);

        return response()->json([
            'message' => 'Pesan curhat berhasil dikirim ke Kotak BK.',
        ]);
    }

    public function triggerPhotoSession(Request $request): JsonResponse
    {
        if (! $request->user()->isGuru() && ! $request->user()->isAdmin()) {
            abort(403);
        }

        $countdown = [
            'id' => Str::random(10),
            'by' => $request->user()->name,
            'trigger_at_ms' => (int) round(microtime(true) * 1000) + 3400,
        ];

        Cache::put('space_photo_countdown', $countdown, now()->addSeconds(10));

        return response()->json(['photo_countdown' => $countdown]);
    }

    /**
     * @return array{time_mode: string, weather: string, campfire: bool}
     */
    private function getEnvironment(): array
    {
        $cached = Cache::get('space_environment');
        if (is_array($cached)) {
            return [
                'time_mode' => (string) ($cached['time_mode'] ?? 'auto'),
                'weather' => (string) ($cached['weather'] ?? 'auto'),
                'campfire' => (bool) ($cached['campfire'] ?? false),
            ];
        }

        return [
            'time_mode' => 'auto',
            'weather' => 'auto',
            'campfire' => false,
        ];
    }

    public function toggleDoor(Request $request, Room $room): JsonResponse
    {
        if (! $request->user()->isGuru() && ! $request->user()->isAdmin()) {
            abort(403);
        }

        $room->update(['door_locked' => ! $room->door_locked]);
        $this->forgetRoomsCache();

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

        $cachedP = Cache::get("space_p:{$user->id}");
        if (is_array($cachedP)) {
            $cachedP['mic_allowed'] = $nextAllowed;
            $cachedP['mic_on'] = $nextAllowed;
            $cachedP['hand_raised'] = false;
            Cache::put("space_p:{$user->id}", $cachedP, 300);
        }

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

        $cachedP = Cache::get("space_p:{$request->user()->id}");
        if (is_array($cachedP)) {
            $cachedP['chat_message'] = $message;
            $cachedP['chat_expires_ms'] = $expiresAt->getTimestampMs();
            Cache::put("space_p:{$request->user()->id}", $cachedP, 300);
        }

        return response()->json([
            'chat_message' => $message,
            'chat_expires_at' => $expiresAt->toIso8601String(),
        ]);
    }

    public function updateAvatar(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'accessory' => ['required', 'string', 'in:none,hijab,topi,peci'],
            'avatar_color' => ['required', 'string', 'max:20'],
        ]);

        $request->user()->update([
            'accessory' => $validated['accessory'],
            'avatar_color' => $validated['avatar_color'],
        ]);

        $uid = $request->user()->id;
        $meta = Cache::get("space_client:{$uid}");
        if (is_array($meta)) {
            $meta['accessory'] = $validated['accessory'];
            $meta['color'] = $validated['avatar_color'];
            Cache::put("space_client:{$uid}", $meta, 7200);
        }
        $cachedP = Cache::get("space_p:{$uid}");
        if (is_array($cachedP)) {
            $cachedP['accessory'] = $validated['accessory'];
            $cachedP['color'] = $validated['avatar_color'];
            Cache::put("space_p:{$uid}", $cachedP, 300);
        }

        return response()->json([
            'accessory' => $validated['accessory'],
            'avatar_color' => $validated['avatar_color'],
        ]);
    }

    public function updateWhiteboard(Request $request, Room $room): JsonResponse
    {
        if (! $request->user()->isGuru() && ! $request->user()->isAdmin()) {
            abort(403);
        }

        $validated = $request->validate([
            'content' => ['nullable', 'string', 'max:2000'],
        ]);

        $room->update([
            'whiteboard_content' => filled($validated['content'] ?? null) ? trim((string) $validated['content']) : null,
        ]);
        $this->forgetRoomsCache();

        return response()->json([
            'slug' => $room->slug,
            'whiteboard_content' => $room->whiteboard_content,
        ]);
    }

    public function summon(Request $request): JsonResponse
    {
        if (! $request->user()->isGuru() && ! $request->user()->isAdmin()) {
            abort(403);
        }

        $validated = $request->validate([
            'room_slug' => ['required', 'string', 'max:60', 'alpha_dash'],
            'room_name' => ['required', 'string', 'max:100'],
        ]);

        $summon = [
            'id' => Str::random(10),
            'room_slug' => $validated['room_slug'],
            'room_name' => $validated['room_name'],
            'by' => $request->user()->name,
            'created_at' => now()->toIso8601String(),
        ];

        Cache::put('space_summon', $summon, now()->addSeconds(30));

        return response()->json(['summon' => $summon]);
    }

    public function updateLearningMode(Request $request, Room $room): JsonResponse
    {
        abort_unless($request->user()->isGuru() || $request->user()->isAdmin(), 403);

        $validated = $request->validate([
            'active' => ['required', 'boolean'],
            'type' => ['required', 'string', 'in:board,slide,quiz'],
            'title' => ['nullable', 'string', 'max:140'],
            'board_text' => ['nullable', 'string', 'max:3000'],
            'slide_url' => ['nullable', 'string', 'max:500'],
            'slide_notes' => ['nullable', 'string', 'max:2000'],
            'quiz_question' => ['nullable', 'string', 'max:500'],
            'quiz_options' => ['nullable', 'array'],
            'quiz_options.a' => ['nullable', 'string', 'max:180'],
            'quiz_options.b' => ['nullable', 'string', 'max:180'],
            'quiz_options.c' => ['nullable', 'string', 'max:180'],
            'quiz_options.d' => ['nullable', 'string', 'max:180'],
            'quiz_correct' => ['nullable', 'string', 'in:a,b,c,d'],
        ]);

        $prevPayload = is_array($room->learning_payload) ? $room->learning_payload : [];
        $sameQuestion = ($prevPayload['quiz_question'] ?? '') === ($validated['quiz_question'] ?? '');

        $payload = [
            'title' => $validated['title'] ?? '',
            'board_text' => $validated['board_text'] ?? '',
            'slide_url' => $validated['slide_url'] ?? '',
            'slide_notes' => $validated['slide_notes'] ?? '',
            'quiz_question' => $validated['quiz_question'] ?? '',
            'quiz_options' => [
                'a' => $validated['quiz_options']['a'] ?? '',
                'b' => $validated['quiz_options']['b'] ?? '',
                'c' => $validated['quiz_options']['c'] ?? '',
                'd' => $validated['quiz_options']['d'] ?? '',
            ],
            'quiz_correct' => $validated['quiz_correct'] ?? 'a',
            'quiz_answers' => $sameQuestion ? ($prevPayload['quiz_answers'] ?? []) : [],
            'teacher_name' => $request->user()->name,
            'updated_at' => now()->toIso8601String(),
        ];

        $room->update([
            'learning_mode_active' => $validated['active'],
            'learning_mode_type' => $validated['type'],
            'learning_payload' => $payload,
            'whiteboard_content' => $validated['type'] === 'board'
                ? ($validated['board_text'] ?? $room->whiteboard_content)
                : $room->whiteboard_content,
        ]);
        $this->forgetRoomsCache();

        return response()->json([
            'slug' => $room->slug,
            'learning_mode_active' => $room->learning_mode_active,
            'learning_mode_type' => $room->learning_mode_type,
            'learning_payload' => $room->learning_payload,
        ]);
    }

    public function uploadLearningFile(Request $request, Room $room): JsonResponse
    {
        abort_unless($request->user()->isGuru() || $request->user()->isAdmin(), 403);

        $validated = $request->validate([
            'file' => ['required', 'file', 'mimes:pdf,ppt,pptx,png,jpg,jpeg,webp', 'max:20480'],
        ]);

        $file = $validated['file'];
        $path = $file->store("learning-slides/{$room->slug}", 'public');

        return response()->json([
            'url' => '/storage/'.ltrim($path, '/'),
            'filename' => $file->getClientOriginalName(),
            'ext' => strtolower($file->getClientOriginalExtension()),
        ]);
    }

    public function submitLearningAnswer(Request $request, Room $room): JsonResponse
    {
        $validated = $request->validate([
            'answer' => ['required', 'string', 'in:a,b,c,d'],
        ]);

        if (! $room->learning_mode_active || $room->learning_mode_type !== 'quiz') {
            return response()->json(['message' => 'Mode kuis sedang tidak aktif di ruangan ini.'], 422);
        }

        $user = $request->user();
        $payload = is_array($room->learning_payload) ? $room->learning_payload : [];
        $correctOption = $payload['quiz_correct'] ?? 'a';
        $isCorrect = $validated['answer'] === $correctOption;

        $answers = is_array($payload['quiz_answers'] ?? null) ? $payload['quiz_answers'] : [];
        $answers[(string) $user->id] = [
            'user_id' => $user->id,
            'name' => $user->name,
            'answer' => $validated['answer'],
            'is_correct' => $isCorrect,
        ];
        $payload['quiz_answers'] = $answers;

        $room->update(['learning_payload' => $payload]);
        $this->forgetRoomsCache();

        return response()->json([
            'correct' => $isCorrect,
            'answer' => $validated['answer'],
        ]);
    }

    private function forgetRoomsCache(): void
    {
        Cache::forget('space_rooms_base');
    }

    /**
     * @return array<string, mixed>
     */
    private function cacheClientIdentity(User $user, string $token): array
    {
        $meta = [
            'token' => $token,
            'name' => $user->name,
            'gender' => $user->gender?->value ?? 'L',
            'role' => $user->role->value,
            'color' => $user->avatar_color,
            'accessory' => $user->accessory ?? 'none',
        ];
        Cache::put("space_client:{$user->id}", $meta, 7200);

        return $meta;
    }

    private function registerActiveUid(int $userId): void
    {
        $uids = Cache::get('space_active_uids', []);
        if (! is_array($uids)) {
            $uids = [];
        }
        if (! in_array($userId, $uids, true)) {
            $uids[] = $userId;
            Cache::put('space_active_uids', array_values(array_unique($uids)), 600);
        }
    }

    /**
     * @return array{ver: string, rooms: array<string, array<string, mixed>>}
     */
    private function getBaseRoomsBundle(): array
    {
        return Cache::remember('space_rooms_base', 5, function (): array {
            $rooms = Room::query()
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
                        'whiteboard_content' => $room->whiteboard_content,
                        'learning_mode_active' => (bool) $room->learning_mode_active,
                        'learning_mode_type' => $room->learning_mode_type ?? 'board',
                        'learning_payload' => is_array($room->learning_payload) ? $room->learning_payload : null,
                    ],
                ])
                ->all();

            return [
                'ver' => substr(md5(json_encode($rooms) ?: ''), 0, 12),
                'rooms' => $rooms,
            ];
        });
    }

    /**
     * @param  array<string, array<string, mixed>>  $baseRooms
     * @return array<string, array<string, mixed>>
     */
    private function formatRoomsForRole(array $baseRooms, bool $isSiswa, int $userId): array
    {
        if (! $isSiswa) {
            return $baseRooms;
        }

        $uid = (string) $userId;
        foreach ($baseRooms as $slug => $roomData) {
            $payload = $roomData['learning_payload'] ?? null;
            if (is_array($payload)) {
                $myAnswer = $payload['quiz_answers'][$uid] ?? null;
                unset($payload['quiz_correct'], $payload['quiz_answers']);
                $payload['my_answer'] = $myAnswer;
                $baseRooms[$slug]['learning_payload'] = $payload;
            }
        }

        return $baseRooms;
    }

    /**
     * @return array<string, array<string, mixed>>
     */
    private function serializeRooms(): array
    {
        $user = auth()->user();
        $isSiswa = $user && $user->isSiswa();
        $bundle = $this->getBaseRoomsBundle();

        return $this->formatRoomsForRole($bundle['rooms'], (bool) $isSiswa, (int) ($user?->id ?? 0));
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function serializeParticipants(): array
    {
        $nowMs = (int) round(microtime(true) * 1000);
        $cutoffMs = $nowMs - 300000;

        $dbFallback = Cache::remember('space_db_presences_fallback', 3, function (): array {
            return SpacePresence::query()
                ->with('user:id,name,gender,role,avatar_color,accessory')
                ->where('last_seen_at', '>=', now()->subMinutes(5))
                ->get()
                ->filter(fn (SpacePresence $p): bool => $p->user !== null)
                ->mapWithKeys(fn (SpacePresence $p): array => [
                    $p->user_id => [
                        'user_id' => $p->user_id,
                        'name' => $p->user->name,
                        'gender' => $p->user->gender?->value ?? 'L',
                        'role' => $p->user->role->value,
                        'color' => $p->user->avatar_color,
                        'accessory' => $p->user->accessory ?? 'none',
                        'room_slug' => $p->room_slug,
                        'x' => (float) $p->x,
                        'z' => (float) $p->z,
                        'vx' => 0.0,
                        'vz' => 0.0,
                        'rot_y' => (float) $p->rot_y,
                        'seat_id' => $p->seat_id,
                        'mic_on' => (bool) $p->mic_on,
                        'mic_allowed' => (bool) $p->mic_allowed,
                        'hand_raised' => (bool) $p->hand_raised,
                        'chat_message' => ($p->chat_expires_at && $p->chat_expires_at->isFuture()) ? $p->chat_message : null,
                        'emoji_reaction' => ($p->emoji_expires_at && $p->emoji_expires_at->isFuture()) ? $p->emoji_reaction : null,
                        'sfu_session_id' => $p->sfu_session_id,
                        'sfu_track_name' => $p->sfu_track_name,
                    ],
                ])
                ->all();
        });

        $activeUids = Cache::get('space_active_uids', []);
        if (! is_array($activeUids)) {
            $activeUids = [];
        }
        $allUids = array_values(array_unique(array_merge(array_keys($dbFallback), $activeUids)));
        if ($allUids === []) {
            return [];
        }

        $cacheKeys = array_map(fn (int $uid): string => "space_p:{$uid}", $allUids);
        $liveMap = Cache::many($cacheKeys);

        $result = [];
        foreach ($allUids as $uid) {
            $live = $liveMap["space_p:{$uid}"] ?? null;
            if (is_array($live)) {
                if (($live['last_seen_ms'] ?? 0) < $cutoffMs) {
                    continue;
                }
                $result[] = [
                    'user_id' => $live['user_id'],
                    'name' => $live['name'],
                    'gender' => $live['gender'],
                    'role' => $live['role'],
                    'color' => $live['color'],
                    'accessory' => $live['accessory'] ?? 'none',
                    'room_slug' => $live['room_slug'],
                    'x' => $live['x'],
                    'z' => $live['z'],
                    'vx' => $live['vx'] ?? 0.0,
                    'vz' => $live['vz'] ?? 0.0,
                    'rot_y' => $live['rot_y'],
                    'seat_id' => $live['seat_id'],
                    'mic_on' => $live['mic_on'],
                    'mic_allowed' => $live['mic_allowed'],
                    'hand_raised' => $live['hand_raised'],
                    'chat_message' => (($live['chat_expires_ms'] ?? 0) > $nowMs) ? $live['chat_message'] : null,
                    'emoji_reaction' => (($live['emoji_expires_ms'] ?? 0) > $nowMs) ? $live['emoji_reaction'] : null,
                    'sfu_session_id' => $live['sfu_session_id'],
                    'sfu_track_name' => $live['sfu_track_name'],
                ];
            } elseif (isset($dbFallback[$uid])) {
                $result[] = $dbFallback[$uid];
            }
        }

        return $result;
    }

    public function claimBadge(Request $request, SatriaBadge $satriaBadge): JsonResponse
    {
        $validated = $request->validate([
            'answer' => ['required', 'string', 'in:a,b,c,d'],
        ]);

        if ($validated['answer'] !== $satriaBadge->correct_option) {
            return response()->json([
                'correct' => false,
                'message' => 'Jawaban belum tepat, coba periksa lagi!',
            ], 422);
        }

        $userId = $request->user()->id;

        BadgeClaim::query()->firstOrCreate(
            [
                'user_id' => $userId,
                'satria_badge_id' => $satriaBadge->id,
            ],
            [
                'claimed_at' => now(),
            ]
        );

        return response()->json([
            'correct' => true,
            'claimed_badge_ids' => BadgeClaim::query()
                ->where('user_id', $userId)
                ->pluck('satria_badge_id')
                ->values()
                ->all(),
            'badge_leaderboard' => $this->serializeBadgeLeaderboard(),
        ]);
    }

    public function submitBasketScore(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'score' => ['required', 'integer', 'min:0', 'max:500'],
        ]);

        GameScore::query()->create([
            'user_id' => $request->user()->id,
            'game' => 'basket',
            'score' => $validated['score'],
        ]);

        return response()->json([
            'score' => $validated['score'],
            'basket_leaderboard' => $this->serializeBasketLeaderboard(),
        ]);
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function serializeBadgeLeaderboard(): array
    {
        return BadgeClaim::query()
            ->join('users', 'badge_claims.user_id', '=', 'users.id')
            ->join('satria_badges', 'badge_claims.satria_badge_id', '=', 'satria_badges.id')
            ->select(
                'users.id as user_id',
                'users.name',
                DB::raw('COUNT(badge_claims.id) as badge_count'),
                DB::raw('SUM(satria_badges.points) as total_points')
            )
            ->groupBy('users.id', 'users.name')
            ->orderByDesc('total_points')
            ->orderByDesc('badge_count')
            ->limit(5)
            ->get()
            ->map(fn ($row): array => [
                'user_id' => (int) $row->user_id,
                'name' => $row->name,
                'badge_count' => (int) $row->badge_count,
                'total_points' => (int) $row->total_points,
            ])
            ->all();
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function serializeBasketLeaderboard(): array
    {
        return GameScore::query()
            ->join('users', 'game_scores.user_id', '=', 'users.id')
            ->where('game_scores.game', 'basket')
            ->select('users.id as user_id', 'users.name', DB::raw('MAX(game_scores.score) as best_score'))
            ->groupBy('users.id', 'users.name')
            ->orderByDesc('best_score')
            ->limit(5)
            ->get()
            ->map(fn ($row): array => [
                'user_id' => (int) $row->user_id,
                'name' => $row->name,
                'best_score' => (int) $row->best_score,
            ])
            ->all();
    }
}
