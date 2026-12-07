<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('rooms')) {
            return;
        }

        $now = now();
        $rooms = [
            [
                'slug' => 'gazebo',
                'name' => 'Gazebo Halaman',
                'layout_type' => 'gazebo_circle',
                'capacity' => 10,
                'door_locked' => false,
                'is_active' => true,
            ],
            [
                'slug' => 'meja-1',
                'name' => 'Meja Ngobrol 1 (Halaman)',
                'layout_type' => 'pair_table',
                'capacity' => 2,
                'door_locked' => false,
                'is_active' => true,
            ],
            [
                'slug' => 'meja-2',
                'name' => 'Meja Ngobrol 2 (Halaman)',
                'layout_type' => 'pair_table',
                'capacity' => 2,
                'door_locked' => false,
                'is_active' => true,
            ],
            [
                'slug' => 'meja-3',
                'name' => 'Meja Ngobrol 3 (Halaman)',
                'layout_type' => 'pair_table',
                'capacity' => 2,
                'door_locked' => false,
                'is_active' => true,
            ],
            [
                'slug' => 'meja-4',
                'name' => 'Meja Ngobrol 4 (Halaman)',
                'layout_type' => 'pair_table',
                'capacity' => 2,
                'door_locked' => false,
                'is_active' => true,
            ],
        ];

        foreach ($rooms as $room) {
            DB::table('rooms')->updateOrInsert(
                ['slug' => $room['slug']],
                array_merge($room, [
                    'updated_at' => $now,
                    'created_at' => $now,
                ])
            );
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('rooms')) {
            return;
        }

        DB::table('rooms')
            ->whereIn('slug', ['gazebo', 'meja-1', 'meja-2', 'meja-3', 'meja-4'])
            ->delete();
    }
};
