<?php

use App\Models\Room;
use App\Models\SatriaBadge;
use App\Models\SpacePresence;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

beforeEach(function (): void {
    Cache::flush();

    Room::query()->updateOrCreate(
        ['slug' => 'kelas'],
        [
            'name' => 'Ruang Kelas',
            'layout_type' => 'classroom_grid',
            'capacity' => 40,
            'door_locked' => false,
            'is_active' => true,
        ]
    );

    Room::query()->updateOrCreate(
        ['slug' => 'media'],
        [
            'name' => 'Ruang Media',
            'layout_type' => 'circular_table',
            'capacity' => 20,
            'door_locked' => false,
            'is_active' => true,
        ]
    );
});

it('redirects admin to admin dashboard and guru or siswa directly to virtual space on login', function (): void {
    $admin = User::factory()->admin()->create();
    $guru = User::factory()->guru()->create();
    $siswa = User::factory()->siswa()->create();

    $this->post('/login', ['username' => $admin->username, 'password' => 'password'])
        ->assertRedirect(route('admin.dashboard'));
    $this->post('/logout');

    $this->post('/login', ['username' => $guru->username, 'password' => 'password'])
        ->assertRedirect(route('space.index'));
    $this->post('/logout');

    $this->post('/login', ['username' => $siswa->username, 'password' => 'password'])
        ->assertRedirect(route('space.index'));
});

it('prevents guru and siswa from accessing admin dashboard', function (): void {
    $guru = User::factory()->guru()->create();
    $siswa = User::factory()->siswa()->create();

    $this->actingAs($guru)->get('/admin/dashboard')->assertForbidden();
    $this->actingAs($siswa)->get('/admin/dashboard')->assertForbidden();
});

it('allows admin to create users and toggle room door lock', function (): void {
    $admin = User::factory()->admin()->create();
    $kelas = Room::query()->where('slug', 'kelas')->firstOrFail();

    $this->actingAs($admin)->get('/admin/dashboard')->assertOk();

    $this->actingAs($admin)->post('/admin/users', [
        'name' => 'Siswa Baru',
        'username' => 'siswa_baru',
        'gender' => 'P',
        'password' => 'password',
        'role' => 'siswa',
    ])->assertRedirect();

    $this->assertDatabaseHas('users', [
        'username' => 'siswa_baru',
        'gender' => 'P',
        'role' => 'siswa',
        'is_active' => true,
    ]);

    $this->actingAs($admin)->post("/admin/rooms/{$kelas->id}/toggle-lock")->assertRedirect();
    expect($kelas->fresh()->door_locked)->toBeTrue();
});

it('allows guru to close doors and toggle student mic, while forbidding siswa', function (): void {
    $guru = User::factory()->guru()->create();
    $siswa = User::factory()->siswa()->create();

    $this->actingAs($siswa)->post('/space/rooms/kelas/toggle-door')->assertForbidden();
    $this->actingAs($siswa)->post("/space/students/{$siswa->id}/toggle-mic")->assertForbidden();

    $this->actingAs($guru)
        ->post('/space/rooms/kelas/toggle-door')
        ->assertOk()
        ->assertJsonPath('room.door_locked', true);

    $this->actingAs($guru)
        ->post("/space/students/{$siswa->id}/toggle-mic")
        ->assertOk()
        ->assertJsonPath('mic_allowed', true);

    $this->assertDatabaseHas('space_presences', [
        'user_id' => $siswa->id,
        'mic_allowed' => true,
        'mic_on' => true,
    ]);
});

it('syncs participant coordinates and creates sfu session', function (): void {
    $siswa = User::factory()->siswa()->create();

    $this->actingAs($siswa)
        ->post('/space/sync', [
            'room_slug' => 'media',
            'x' => 15.0,
            'z' => 3.7,
            'rot_y' => 1.5,
            'seat_id' => 45,
            'mic_on' => false,
            'hand_raised' => true,
        ])
        ->assertOk()
        ->assertJsonPath('rooms.media.capacity', 20)
        ->assertJsonPath('rooms.kelas.capacity', 40);

    $this->actingAs($siswa)
        ->post('/space/sync', [
            'room_slug' => 'kelas-7a',
            'x' => -32.0,
            'z' => 39.0,
            'rot_y' => 0.0,
            'seat_id' => 1100,
            'mic_on' => false,
            'hand_raised' => true,
        ])
        ->assertOk()
        ->assertJsonPath('participants.0.room_slug', 'kelas-7a');

    $this->actingAs($siswa)
        ->post('/space/chat', ['message' => 'Halo teman-teman!'])
        ->assertOk()
        ->assertJsonPath('chat_message', 'Halo teman-teman!');

    $this->actingAs($siswa)
        ->post('/space/sync', [
            'room_slug' => 'meja-1',
            'x' => 8.75,
            'z' => 11.5,
            'rot_y' => 1.57,
            'seat_id' => 71,
            'mic_on' => true,
            'hand_raised' => false,
        ])
        ->assertOk()
        ->assertJsonPath('participants.0.chat_message', 'Halo teman-teman!');

    config()->set('services.cloudflare_realtime.app_id', 'test-app-id');
    config()->set('services.cloudflare_realtime.app_secret', 'test-secret');

    Http::fake([
        'https://rtc.live.cloudflare.com/*' => Http::response(['sessionId' => 'cf-test-session-123'], 201),
    ]);

    $this->actingAs($siswa)
        ->post('/space/sfu/sessions', [])
        ->assertOk()
        ->assertJsonPath('sessionId', 'cf-test-session-123');

    $rawSdp = "v=0\r\na=sendonly\r\n";
    $this->actingAs($siswa)
        ->post('/space/sfu/sessions/cf-test-session-123/tracks', [
            'sessionDescription' => ['type' => 'offer', 'sdp' => $rawSdp],
            'tracks' => [['location' => 'local', 'mid' => '0', 'trackName' => 'mic-1']],
        ])
        ->assertOk();

    Http::assertSent(function (Request $request): bool {
        if (! str_ends_with($request->url(), '/tracks/new')) {
            return false;
        }

        $sdp = $request->data()['sessionDescription']['sdp'] ?? '';

        return str_ends_with($sdp, "\r\n");
    });
});

it('blocks inactive accounts at login and imports users from spreadsheet with password equal to username', function (): void {
    $admin = User::factory()->admin()->create();

    $csv = implode("\n", [
        'nama,username,jenis_kelamin,role,status',
        'Siti Aminah,siti_7a,P,siswa,aktif',
        'Bambang,bambang_7a,L,siswa,nonaktif',
    ]);

    $file = UploadedFile::fake()->createWithContent('siswa.csv', $csv);

    $this->actingAs($admin)
        ->post('/admin/users/import', ['file' => $file])
        ->assertRedirect();

    $this->assertDatabaseHas('users', [
        'username' => 'siti_7a',
        'gender' => 'P',
        'is_active' => true,
    ]);
    $this->assertDatabaseHas('users', [
        'username' => 'bambang_7a',
        'gender' => 'L',
        'is_active' => false,
    ]);

    $this->post('/logout');

    // Active imported user logs in with password == username
    $this->post('/login', ['username' => 'siti_7a', 'password' => 'siti_7a'])
        ->assertRedirect(route('space.index'));
    $this->post('/logout');

    // Inactive imported user is blocked with clear message and inactive_username flash
    $this->post('/login', ['username' => 'bambang_7a', 'password' => 'bambang_7a'])
        ->assertSessionHasErrors('username')
        ->assertSessionHas('inactive_username', 'bambang_7a');
    $this->assertGuest();

    // Inactive student submits activation request
    $this->post('/activation-request', [
        'username' => 'bambang_7a',
        'note' => 'Kelas 7-A',
    ])->assertSessionHas('success');

    $bambang = User::query()->where('username', 'bambang_7a')->firstOrFail();
    expect($bambang->activation_requested_at)->not->toBeNull();
    expect($bambang->activation_note)->toBe('Kelas 7-A');

    // Admin activates user, clearing activation request, then user can log in
    $this->actingAs($admin)
        ->post("/admin/users/{$bambang->id}/toggle-active")
        ->assertRedirect();
    expect($bambang->fresh()->is_active)->toBeTrue();
    expect($bambang->fresh()->activation_requested_at)->toBeNull();

    $this->post('/logout');
    $this->post('/login', ['username' => 'bambang_7a', 'password' => 'bambang_7a'])
        ->assertRedirect(route('space.index'));
});

it('supports avatar customization, whiteboard updates, teacher summon, emoji reactions, and admin trophies/mading', function (): void {
    $admin = User::factory()->admin()->create();
    $guru = User::factory()->guru()->create();
    $siswa = User::factory()->siswa()->create();
    $room = Room::query()->firstOrCreate(
        ['slug' => 'kelas-7a'],
        ['name' => 'Kelas 7-A', 'layout_type' => 'classroom_grid', 'capacity' => 40, 'is_active' => true]
    );

    // Admin creates & deletes trophy and mading post
    $this->actingAs($admin)
        ->post('/admin/trophies', [
            'title' => 'Juara 1 LKBB',
            'rank' => 'Juara 1',
            'level' => 'Kabupaten',
            'year' => '2026',
            'description' => 'PASSUS SMPN 1 Cipanas',
        ])
        ->assertRedirect();

    $this->assertDatabaseHas('trophies', [
        'title' => 'Juara 1 LKBB',
        'year' => '2026',
    ]);

    $this->actingAs($admin)
        ->post('/admin/mading', [
            'title' => 'Upacara Senin',
            'content' => 'Semua siswa berkumpul di Lapangan SATRIA.',
        ])
        ->assertRedirect();

    $this->assertDatabaseHas('mading_posts', [
        'title' => 'Upacara Senin',
    ]);

    // Siswa updates avatar accessory & color
    $this->actingAs($siswa)
        ->postJson('/space/avatar', [
            'accessory' => 'hijab',
            'avatar_color' => '#10B981',
        ])
        ->assertOk()
        ->assertJson([
            'accessory' => 'hijab',
            'avatar_color' => '#10B981',
        ]);

    expect($siswa->fresh()->accessory)->toBe('hijab');
    expect($siswa->fresh()->avatar_color)->toBe('#10B981');

    // Siswa cannot update whiteboard or summon
    $this->actingAs($siswa)
        ->postJson("/space/rooms/{$room->slug}/whiteboard", ['content' => 'Hack'])
        ->assertForbidden();

    $this->actingAs($siswa)
        ->postJson('/space/summon', ['room_slug' => 'lapangan', 'room_name' => 'Lapangan SATRIA'])
        ->assertForbidden();

    // Guru updates whiteboard & sends summon
    $this->actingAs($guru)
        ->postJson("/space/rooms/{$room->slug}/whiteboard", ['content' => 'Tugas Matematika Hal. 12'])
        ->assertOk()
        ->assertJson([
            'slug' => 'kelas-7a',
            'whiteboard_content' => 'Tugas Matematika Hal. 12',
        ]);

    expect($room->fresh()->whiteboard_content)->toBe('Tugas Matematika Hal. 12');

    $this->actingAs($guru)
        ->postJson('/space/summon', [
            'room_slug' => 'lapangan',
            'room_name' => 'Lapangan SATRIA',
        ])
        ->assertOk()
        ->assertJsonPath('summon.room_slug', 'lapangan');

    // Siswa syncs with emoji reaction and receives active_summon & whiteboard content
    $syncResponse = $this->actingAs($siswa)
        ->postJson('/space/sync', [
            'room_slug' => 'lapangan',
            'x' => -34,
            'z' => 7,
            'rot_y' => 0,
            'mic_on' => false,
            'hand_raised' => false,
            'emoji_reaction' => '👏',
        ])
        ->assertOk();

    $syncResponse->assertJsonPath('active_summon.room_slug', 'lapangan');
    $syncResponse->assertJsonPath('rooms.kelas-7a.whiteboard_content', 'Tugas Matematika Hal. 12');
    $this->assertDatabaseHas('space_presences', [
        'user_id' => $siswa->id,
        'emoji_reaction' => '👏',
    ]);
});

it('requires correct quiz answer to claim satria badge and records basketball mini-game scores', function (): void {
    $admin = User::factory()->admin()->create();
    $siswa = User::factory()->siswa()->create();

    $this->actingAs($admin)
        ->post('/admin/badges', [
            'slug' => 'kantin-uji',
            'title' => 'Lencana Kejujuran',
            'location_name' => 'Kantin',
            'x' => 10,
            'z' => 10,
            'question' => 'Ibukota Jawa Barat adalah?',
            'option_a' => 'Bandung',
            'option_b' => 'Semarang',
            'option_c' => 'Surabaya',
            'option_d' => 'Serang',
            'correct_option' => 'a',
        ])
        ->assertRedirect();

    $badge = SatriaBadge::query()->where('slug', 'kantin-uji')->firstOrFail();

    // Wrong answer rejected
    $this->actingAs($siswa)
        ->postJson("/space/badges/{$badge->id}/claim", ['answer' => 'b'])
        ->assertStatus(422)
        ->assertJson(['correct' => false]);

    $this->assertDatabaseMissing('badge_claims', [
        'user_id' => $siswa->id,
        'satria_badge_id' => $badge->id,
    ]);

    // Correct answer claims badge
    $this->actingAs($siswa)
        ->postJson("/space/badges/{$badge->id}/claim", ['answer' => 'a'])
        ->assertOk()
        ->assertJson(['correct' => true]);

    $this->assertDatabaseHas('badge_claims', [
        'user_id' => $siswa->id,
        'satria_badge_id' => $badge->id,
    ]);

    // Submit basketball mini-game score
    $this->actingAs($siswa)
        ->postJson('/space/games/basket', ['score' => 24])
        ->assertOk()
        ->assertJsonPath('score', 24)
        ->assertJsonPath('basket_leaderboard.0.best_score', 24);

    $this->assertDatabaseHas('game_scores', [
        'user_id' => $siswa->id,
        'game' => 'basket',
        'score' => 24,
    ]);
});

it('allows teachers to configure per-room learning mode and students to submit quiz answers', function (): void {
    $guru = User::factory()->guru()->create();
    $siswa = User::factory()->siswa()->create();
    $room = Room::query()->firstOrCreate(
        ['slug' => 'kelas-8a'],
        ['name' => 'Kelas 8-A', 'layout_type' => 'classroom_grid', 'capacity' => 40, 'is_active' => true]
    );

    // Siswa cannot toggle learning mode
    $this->actingAs($siswa)
        ->postJson("/space/rooms/{$room->slug}/learning-mode", [
            'active' => true,
            'type' => 'board',
        ])
        ->assertForbidden();

    // Guru activates quiz learning mode for this room
    $this->actingAs($guru)
        ->postJson("/space/rooms/{$room->slug}/learning-mode", [
            'active' => true,
            'type' => 'quiz',
            'title' => 'Kuis IPA',
            'quiz_question' => 'Rumus kimia air adalah?',
            'quiz_options' => [
                'a' => 'CO2',
                'b' => 'H2O',
                'c' => 'O2',
                'd' => 'NaCl',
            ],
            'quiz_correct' => 'b',
        ])
        ->assertOk()
        ->assertJsonPath('learning_mode_active', true)
        ->assertJsonPath('learning_mode_type', 'quiz');

    // Siswa submits correct answer
    $this->actingAs($siswa)
        ->postJson("/space/rooms/{$room->slug}/learning-answer", ['answer' => 'b'])
        ->assertOk()
        ->assertJson([
            'correct' => true,
            'answer' => 'b',
        ]);

    // Sync hides quiz_correct from siswa while exposing my_answer
    $syncResponse = $this->actingAs($siswa)
        ->postJson('/space/sync', [
            'room_slug' => 'kelas-8a',
            'x' => 8,
            'z' => -50,
            'rot_y' => 0,
            'seat_id' => 1,
            'mic_on' => false,
            'hand_raised' => false,
        ])
        ->assertOk();

    $syncResponse->assertJsonPath('rooms.kelas-8a.learning_mode_active', true);
    $syncResponse->assertJsonPath('rooms.kelas-8a.learning_payload.my_answer.answer', 'b');
    expect($syncResponse->json('rooms.kelas-8a.learning_payload.quiz_correct'))->toBeNull();
});

it('handles stateless /api/space/pulse with velocity vectors, rooms_ver delta skipping, and TURN iceServers', function (): void {
    $siswa = User::factory()->siswa()->create();
    Room::query()->firstOrCreate(
        ['slug' => 'lapangan'],
        ['name' => 'Lapangan SATRIA', 'layout_type' => 'open_space', 'capacity' => 200, 'is_active' => true]
    );

    // Visit /space to initialize active_client_token and live cache identity
    $this->actingAs($siswa)->get('/space')->assertOk();
    $presence = SpacePresence::query()->where('user_id', $siswa->id)->firstOrFail();
    $token = $presence->active_client_token;

    // Stateless pulse #1 returns full rooms + rooms_ver + velocity in participants
    $firstPulse = $this->postJson('/api/space/pulse', [
        'user_id' => $siswa->id,
        'client_token' => $token,
        'room_slug' => 'lapangan',
        'x' => -30.5,
        'z' => 8.25,
        'vx' => 11.2,
        'vz' => -2.4,
        'rot_y' => 1.57,
        'mic_on' => true,
        'hand_raised' => false,
    ])->assertOk();

    $ver = $firstPulse->json('rooms_ver');
    expect($ver)->toBeString()->not->toBeEmpty();
    expect($firstPulse->json('rooms'))->toBeArray();

    $selfInList = collect($firstPulse->json('participants'))->firstWhere('user_id', $siswa->id);
    expect($selfInList['vx'])->toBe(11.2);
    expect($selfInList['vz'])->toBe(-2.4);

    // Stateless pulse #2 with matching rooms_ver omits heavy rooms payload
    $secondPulse = $this->postJson('/api/space/pulse', [
        'user_id' => $siswa->id,
        'client_token' => $token,
        'rooms_ver' => $ver,
        'room_slug' => 'lapangan',
        'x' => -28.5,
        'z' => 7.8,
        'vx' => 11.2,
        'vz' => -2.4,
        'rot_y' => 1.57,
        'mic_on' => true,
        'hand_raised' => false,
    ])->assertOk();

    expect($secondPulse->json('rooms'))->toBeNull();

    // Outdated client_token is rejected as superseded
    $this->postJson('/api/space/pulse', [
        'user_id' => $siswa->id,
        'client_token' => 'wrong-old-token-123',
        'room_slug' => 'lapangan',
        'x' => -28.5,
        'z' => 7.8,
        'rot_y' => 1.57,
        'mic_on' => false,
        'hand_raised' => false,
    ])->assertOk()->assertJson(['superseded' => true]);

    // Cloudflare TURN credentials are embedded in /space/sfu/sessions when configured
    config()->set('services.cloudflare_realtime.app_id', 'cf-app-1');
    config()->set('services.cloudflare_realtime.app_secret', 'cf-sec-1');
    config()->set('services.cloudflare_realtime.turn_key_id', 'turn-key-1');
    config()->set('services.cloudflare_realtime.turn_api_token', 'turn-tok-1');

    Http::fake([
        '*/sessions/new' => Http::response(['sessionId' => 'sess-turn-1'], 201),
        '*/turn/keys/*/credentials/generate-ice-servers' => Http::response([
            'iceServers' => [
                ['urls' => ['turns:turn.cloudflare.com:5349?transport=tcp'], 'username' => 'u', 'credential' => 'c'],
            ],
        ], 201),
    ]);

    $this->actingAs($siswa)
        ->postJson('/space/sfu/sessions', [])
        ->assertOk()
        ->assertJsonPath('sessionId', 'sess-turn-1')
        ->assertJsonPath('iceServers.0.urls.0', 'turns:turn.cloudflare.com:5349?transport=tcp');
});

it('supports Cipanas weather/campfire environment, Pohon Harapan wishes, BK curhat privacy, and photo countdown', function (): void {
    $guru = User::factory()->guru()->create();
    $siswa = User::factory()->siswa()->create();

    // Siswa cannot change environment or trigger photo session
    $this->actingAs($siswa)
        ->postJson('/space/environment', [
            'time_mode' => 'malam',
            'weather' => 'kabut',
            'campfire' => true,
        ])
        ->assertForbidden();

    $this->actingAs($siswa)
        ->postJson('/space/photo-session')
        ->assertForbidden();

    // Guru sets Malam Api Unggun & triggers Foto Bersama countdown
    $this->actingAs($guru)
        ->postJson('/space/environment', [
            'time_mode' => 'malam',
            'weather' => 'kabut',
            'campfire' => true,
        ])
        ->assertOk()
        ->assertJsonPath('environment.campfire', true);

    $this->actingAs($guru)
        ->postJson('/space/photo-session')
        ->assertOk()
        ->assertJsonStructure(['photo_countdown' => ['id', 'by', 'trigger_at_ms']]);

    // Siswa hangs a wish on Pohon Harapan and submits anonymous Curhat BK
    $this->actingAs($siswa)
        ->postJson('/space/wishes', [
            'message' => 'Semoga masuk SMA Negeri favorit!',
            'color' => '#10B981',
        ])
        ->assertOk();

    $this->assertDatabaseHas('wishes', [
        'user_id' => $siswa->id,
        'message' => 'Semoga masuk SMA Negeri favorit!',
    ]);

    $this->actingAs($siswa)
        ->postJson('/space/curhats', [
            'subject' => 'Jadwal Belajar',
            'message' => 'Butuh tips mengatur waktu belajar.',
            'is_anonymous' => true,
        ])
        ->assertOk();

    $this->assertDatabaseHas('curhats', [
        'user_id' => $siswa->id,
        'sender_name' => 'Siswa Anonim',
        'is_anonymous' => true,
    ]);

    // Siswa cannot read other students' curhats; Guru can read them
    $this->actingAs($siswa)
        ->getJson('/space/curhats')
        ->assertForbidden();

    $this->actingAs($guru)
        ->getJson('/space/curhats')
        ->assertOk()
        ->assertJsonFragment(['subject' => 'Jadwal Belajar']);
});
