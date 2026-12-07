<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\Room;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class VirtualSpaceSeeder extends Seeder
{
    public function run(): void
    {
        $rooms = [
            ['slug' => 'kelas', 'name' => 'Ruang Kelas', 'layout_type' => 'classroom_grid', 'capacity' => 40],
            ['slug' => 'media', 'name' => 'Ruang Media', 'layout_type' => 'circular_table', 'capacity' => 20],
            ['slug' => 'gazebo', 'name' => 'Gazebo Halaman', 'layout_type' => 'gazebo_circle', 'capacity' => 10],
            ['slug' => 'meja-1', 'name' => 'Meja Ngobrol 1 (Halaman)', 'layout_type' => 'pair_table', 'capacity' => 2],
            ['slug' => 'meja-2', 'name' => 'Meja Ngobrol 2 (Halaman)', 'layout_type' => 'pair_table', 'capacity' => 2],
            ['slug' => 'meja-3', 'name' => 'Meja Ngobrol 3 (Halaman)', 'layout_type' => 'pair_table', 'capacity' => 2],
            ['slug' => 'meja-4', 'name' => 'Meja Ngobrol 4 (Halaman)', 'layout_type' => 'pair_table', 'capacity' => 2],
        ];

        foreach ($rooms as $room) {
            Room::query()->updateOrCreate(
                ['slug' => $room['slug']],
                [
                    'name' => $room['name'],
                    'layout_type' => $room['layout_type'],
                    'capacity' => $room['capacity'],
                    'door_locked' => false,
                    'is_active' => true,
                ]
            );
        }

        User::query()->updateOrCreate(
            ['username' => 'admin'],
            [
                'name' => 'Administrator',
                'email' => 'admin@virtualsatria.test',
                'password' => Hash::make('password'),
                'role' => UserRole::Admin,
                'avatar_color' => '#09090B',
            ]
        );

        User::query()->updateOrCreate(
            ['username' => 'guru'],
            [
                'name' => 'Bu Sari (Guru)',
                'email' => 'guru@virtualsatria.test',
                'password' => Hash::make('password'),
                'role' => UserRole::Guru,
                'avatar_color' => '#021A54',
            ]
        );

        $students = [
            ['username' => 'siswa', 'email' => 'siswa@virtualsatria.test', 'name' => 'Siswa Demo', 'color' => '#FF85BB'],
            ['username' => 'budi', 'email' => 'budi@virtualsatria.test', 'name' => 'Budi', 'color' => '#3B82F6'],
            ['username' => 'rina', 'email' => 'rina@virtualsatria.test', 'name' => 'Rina', 'color' => '#10B981'],
            ['username' => 'dewi', 'email' => 'dewi@virtualsatria.test', 'name' => 'Dewi', 'color' => '#8B5CF6'],
        ];

        foreach ($students as $student) {
            User::query()->updateOrCreate(
                ['username' => $student['username']],
                [
                    'name' => $student['name'],
                    'email' => $student['email'],
                    'password' => Hash::make('password'),
                    'role' => UserRole::Siswa,
                    'avatar_color' => $student['color'],
                ]
            );
        }
    }
}
