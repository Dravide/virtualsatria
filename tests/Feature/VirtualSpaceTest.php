<?php

use App\Models\Room;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;

uses(RefreshDatabase::class);

beforeEach(function (): void {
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
        'password' => 'password',
        'role' => 'siswa',
    ])->assertRedirect();

    $this->assertDatabaseHas('users', [
        'username' => 'siswa_baru',
        'role' => 'siswa',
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
            'room_slug' => 'gazebo',
            'x' => -14.0,
            'z' => 15.0,
            'rot_y' => 0.0,
            'seat_id' => 62,
            'mic_on' => true,
            'hand_raised' => false,
        ])
        ->assertOk()
        ->assertJsonPath('rooms.gazebo.capacity', 10)
        ->assertJsonPath('rooms.meja-1.capacity', 2);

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
