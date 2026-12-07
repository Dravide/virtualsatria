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

        User::query()->updateOrCreate(
            ['email' => 'admin@virtualsatria.test'],
            [
                'name' => 'Administrator',
                'password' => Hash::make('password'),
                'role' => UserRole::Admin,
                'avatar_color' => '#09090B',
            ]
        );

        User::query()->updateOrCreate(
            ['email' => 'guru@virtualsatria.test'],
            [
                'name' => 'Bu Sari (Guru)',
                'password' => Hash::make('password'),
                'role' => UserRole::Guru,
                'avatar_color' => '#021A54',
            ]
        );

        $students = [
            ['email' => 'siswa@virtualsatria.test', 'name' => 'Siswa Demo', 'color' => '#FF85BB'],
            ['email' => 'budi@virtualsatria.test', 'name' => 'Budi', 'color' => '#3B82F6'],
            ['email' => 'rina@virtualsatria.test', 'name' => 'Rina', 'color' => '#10B981'],
            ['email' => 'dewi@virtualsatria.test', 'name' => 'Dewi', 'color' => '#8B5CF6'],
        ];

        foreach ($students as $student) {
            User::query()->updateOrCreate(
                ['email' => $student['email']],
                [
                    'name' => $student['name'],
                    'password' => Hash::make('password'),
                    'role' => UserRole::Siswa,
                    'avatar_color' => $student['color'],
                ]
            );
        }
    }
}
