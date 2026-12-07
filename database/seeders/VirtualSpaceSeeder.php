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
                'gender' => 'L',
                'email' => 'admin@virtualsatria.test',
                'password' => Hash::make('password'),
                'role' => UserRole::Admin,
                'is_active' => true,
                'avatar_color' => '#09090B',
            ]
        );

        User::query()->updateOrCreate(
            ['username' => 'guru'],
            [
                'name' => 'Bu Sari (Guru)',
                'gender' => 'P',
                'email' => 'guru@virtualsatria.test',
                'password' => Hash::make('password'),
                'role' => UserRole::Guru,
                'is_active' => true,
                'avatar_color' => '#021A54',
            ]
        );

        $students = [
            ['username' => 'siswa', 'gender' => 'L', 'email' => 'siswa@virtualsatria.test', 'name' => 'Siswa Demo', 'color' => '#FF85BB'],
            ['username' => 'budi', 'gender' => 'L', 'email' => 'budi@virtualsatria.test', 'name' => 'Budi', 'color' => '#3B82F6'],
            ['username' => 'rina', 'gender' => 'P', 'email' => 'rina@virtualsatria.test', 'name' => 'Rina', 'color' => '#10B981'],
            ['username' => 'dewi', 'gender' => 'P', 'email' => 'dewi@virtualsatria.test', 'name' => 'Dewi', 'color' => '#8B5CF6'],
        ];

        foreach ($students as $student) {
            User::query()->updateOrCreate(
                ['username' => $student['username']],
                [
                    'name' => $student['name'],
                    'gender' => $student['gender'],
                    'email' => $student['email'],
                    'password' => Hash::make('password'),
                    'role' => UserRole::Siswa,
                    'is_active' => true,
                    'avatar_color' => $student['color'],
                ]
            );
        }
    }
}
