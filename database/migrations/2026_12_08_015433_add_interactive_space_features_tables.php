<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('accessory', 20)->default('none')->after('avatar_color');
        });

        Schema::table('rooms', function (Blueprint $table) {
            $table->text('whiteboard_content')->nullable()->after('is_active');
        });

        Schema::table('space_presences', function (Blueprint $table) {
            $table->string('emoji_reaction', 16)->nullable()->after('chat_expires_at');
            $table->timestamp('emoji_expires_at')->nullable()->after('emoji_reaction');
        });

        Schema::create('trophies', function (Blueprint $table) {
            $table->id();
            $table->string('title', 140);
            $table->string('rank', 60);
            $table->string('level', 80);
            $table->unsignedSmallInteger('year');
            $table->string('description', 255)->nullable();
            $table->timestamps();
        });

        Schema::create('mading_posts', function (Blueprint $table) {
            $table->id();
            $table->string('title', 140);
            $table->text('content');
            $table->string('author_name', 80)->default('Admin Sekolah');
            $table->boolean('is_published')->default(true);
            $table->timestamps();
        });

        $now = now();
        DB::table('trophies')->insert([
            [
                'title' => 'Lomba Keterampilan Baris-Berbaris (LKBB) PASSUS',
                'rank' => 'Juara Umum 1',
                'level' => 'Kabupaten Cianjur',
                'year' => 2025,
                'description' => 'Piala bergilir dan trofi utama pasukan khusus SMPN 1 Cipanas.',
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'title' => 'Olimpiade Sains Nasional (OSN) IPA',
                'rank' => 'Juara 1',
                'level' => 'Provinsi Jawa Barat',
                'year' => 2025,
                'description' => 'Medali emas bidang IPA tingkat SMP.',
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'title' => 'Turnamen Basket Pelajar SATRIA Cup',
                'rank' => 'Juara 1',
                'level' => 'Wilayah Cipanas - Puncak',
                'year' => 2025,
                'description' => 'Tim Basket Putra & Putri SMP Negeri 1 Cipanas.',
                'created_at' => $now,
                'updated_at' => $now,
            ],
        ]);

        DB::table('mading_posts')->insert([
            [
                'title' => 'Selamat Datang di Virtual Space SMPN 1 Cipanas',
                'content' => 'Gunakan joystick atau ketuk lantai untuk berjalan menuju kelas masing-masing. Di Ruang Kelas, silakan duduk dan angkat tangan jika ingin bertanya.',
                'author_name' => 'Kepala Sekolah',
                'is_published' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'title' => 'Kunjungi Ruang PASSUS & Gazebo Taman',
                'content' => 'Lihat deretan piala prestasi sekolah di Ruang PASSUS (sebelah Kepsek) dan gunakan Gazebo Taman untuk diskusi kelompok!',
                'author_name' => 'OSIS SMPN 1 Cipanas',
                'is_published' => true,
                'created_at' => $now,
                'updated_at' => $now,
            ],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('mading_posts');
        Schema::dropIfExists('trophies');

        Schema::table('space_presences', function (Blueprint $table) {
            $table->dropColumn(['emoji_reaction', 'emoji_expires_at']);
        });
        Schema::table('rooms', function (Blueprint $table) {
            $table->dropColumn('whiteboard_content');
        });
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('accessory');
        });
    }
};
