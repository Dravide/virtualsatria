<?php

namespace App\Http\Controllers\Space;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Models\BadgeClaim;
use App\Models\GameScore;
use App\Models\MadingPost;
use App\Models\PassusPhoto;
use App\Models\Room;
use App\Models\SatriaBadge;
use App\Models\SpacePresence;
use App\Models\Trophy;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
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
                'room_slug' => $user->isGuru() ? 'panggung' : 'lapangan',
                'x' => $user->isGuru() ? 5 : -34,
                'z' => $user->isGuru() ? 3 : 7,
                'rot_y' => $user->isGuru() ? -1.57 : 3.14159,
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

        return response()->json([
            'rooms' => $this->serializeRooms(),
            'participants' => $this->serializeParticipants(),
            'active_summon' => Cache::get('space_summon'),
        ]);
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
            'url' => '/storage/' . ltrim($path, '/'),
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
     * @return array<string, array<string, mixed>>
     */
    private function serializeRooms(): array
    {
        $user = auth()->user();
        $isSiswa = $user && $user->isSiswa();

        $baseRooms = Cache::remember('space_rooms_base', 5, function (): array {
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
                        'whiteboard_content' => $room->whiteboard_content,
                        'learning_mode_active' => (bool) $room->learning_mode_active,
                        'learning_mode_type' => $room->learning_mode_type ?? 'board',
                        'learning_payload' => is_array($room->learning_payload) ? $room->learning_payload : null,
                    ],
                ])
                ->all();
        });

        if (! $isSiswa) {
            return $baseRooms;
        }

        $uid = (string) $user->id;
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
     * @return list<array<string, mixed>>
     */
    private function serializeParticipants(): array
    {
        return Cache::remember('space_participants_snap', now()->addMilliseconds(300), function (): array {
            return SpacePresence::query()
                ->with('user:id,name,gender,role,avatar_color,accessory')
                ->where('last_seen_at', '>=', now()->subMinutes(5))
                ->get()
                ->filter(fn (SpacePresence $p): bool => $p->user !== null)
                ->map(fn (SpacePresence $p): array => [
                    'user_id' => $p->user_id,
                    'name' => $p->user->name,
                    'gender' => $p->user->gender?->value ?? 'L',
                    'role' => $p->user->role->value,
                    'color' => $p->user->avatar_color,
                    'accessory' => $p->user->accessory ?? 'none',
                    'room_slug' => $p->room_slug,
                    'x' => $p->x,
                    'z' => $p->z,
                    'rot_y' => $p->rot_y,
                    'seat_id' => $p->seat_id,
                    'mic_on' => $p->mic_on,
                    'mic_allowed' => $p->mic_allowed,
                    'hand_raised' => $p->hand_raised,
                    'chat_message' => ($p->chat_expires_at && $p->chat_expires_at->isFuture()) ? $p->chat_message : null,
                    'emoji_reaction' => ($p->emoji_expires_at && $p->emoji_expires_at->isFuture()) ? $p->emoji_reaction : null,
                    'sfu_session_id' => $p->sfu_session_id,
                    'sfu_track_name' => $p->sfu_track_name,
                ])
                ->values()
                ->all();
        });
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
