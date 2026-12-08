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

        // Remove old placeholder rooms from initial prototype
        DB::table('rooms')
            ->whereIn('slug', ['kelas', 'media', 'gazebo', 'meja-1', 'meja-2', 'meja-3', 'meja-4'])
            ->delete();

        $now = now();
        $rooms = [];

        foreach (['7a', '7b', '7c', '7d', '7e', '7f', '7g', '7h', '7i', '7j', '7k'] as $c) {
            $rooms[] = ['slug' => "kelas-{$c}", 'name' => 'Kelas '.strtoupper($c), 'layout_type' => 'classroom_grid', 'capacity' => 40];
        }
        foreach (['8a', '8b', '8c', '8d', '8e', '8f', '8g', '8h', '8i', '8j', '8k'] as $c) {
            $rooms[] = ['slug' => "kelas-{$c}", 'name' => 'Kelas '.strtoupper($c), 'layout_type' => 'classroom_grid', 'capacity' => 40];
        }
        foreach (['9a', '9b', '9c', '9d', '9e', '9f', '9g-l1', '9h-l2', '9h', '9i', '9j'] as $c) {
            $label = match ($c) {
                '9g-l1' => 'Kelas 9-G (L-1)',
                '9h-l2' => 'Kelas 9-H (L-2)',
                default => 'Kelas '.strtoupper($c),
            };
            $rooms[] = ['slug' => "kelas-{$c}", 'name' => $label, 'layout_type' => 'classroom_grid', 'capacity' => 40];
        }

        $specials = [
            ['slug' => 'media-center', 'name' => 'Ruang Media Center', 'layout_type' => 'circular_table', 'capacity' => 20],
            ['slug' => 'gazebo-taman', 'name' => 'Gazebo Taman', 'layout_type' => 'gazebo_circle', 'capacity' => 10],
            ['slug' => 'ruang-passus', 'name' => 'Ruang PASSUS', 'layout_type' => 'facility', 'capacity' => 0],
            ['slug' => 'lab-bahasa', 'name' => 'Lab. Bahasa', 'layout_type' => 'lab', 'capacity' => 0],
            ['slug' => 'lab-biologi', 'name' => 'Lab. IPA Biologi', 'layout_type' => 'lab', 'capacity' => 0],
            ['slug' => 'lab-fisika', 'name' => 'Lab. IPA Fisika', 'layout_type' => 'lab', 'capacity' => 0],
            ['slug' => 'perpustakaan', 'name' => 'Perpustakaan', 'layout_type' => 'facility', 'capacity' => 0],
            ['slug' => 'aula-serbaguna', 'name' => 'Aula Serbaguna', 'layout_type' => 'facility', 'capacity' => 0],
            ['slug' => 'lapangan', 'name' => 'Lapangan SATRIA', 'layout_type' => 'court', 'capacity' => 0],
            ['slug' => 'panggung', 'name' => 'Panggung', 'layout_type' => 'stage', 'capacity' => 0],
            ['slug' => 'ruang-guru', 'name' => 'Ruang Guru', 'layout_type' => 'facility', 'capacity' => 0],
            ['slug' => 'ruang-kepsek', 'name' => 'Kepsek & Meeting', 'layout_type' => 'facility', 'capacity' => 0],
            ['slug' => 'ruang-tu', 'name' => 'Ruang TU', 'layout_type' => 'facility', 'capacity' => 0],
            ['slug' => 'ruang-konseling', 'name' => 'Ruang Konseling', 'layout_type' => 'facility', 'capacity' => 0],
            ['slug' => 'ruang-uks', 'name' => 'Ruang UKS', 'layout_type' => 'facility', 'capacity' => 0],
            ['slug' => 'mesjid', 'name' => 'Mesjid', 'layout_type' => 'facility', 'capacity' => 0],
            ['slug' => 'mushola', 'name' => 'Mushola', 'layout_type' => 'facility', 'capacity' => 0],
        ];

        foreach (array_merge($rooms, $specials) as $room) {
            DB::table('rooms')->updateOrInsert(
                ['slug' => $room['slug']],
                array_merge($room, [
                    'door_locked' => false,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ])
            );
        }
    }

    public function down(): void
    {
        // Keep rooms intact on rollback
    }
};
