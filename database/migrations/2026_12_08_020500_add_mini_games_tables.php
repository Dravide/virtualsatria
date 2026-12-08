<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('satria_badges', function (Blueprint $table): void {
            $table->id();
            $table->string('slug')->unique();
            $table->string('title');
            $table->string('location_name');
            $table->double('x')->default(0);
            $table->double('z')->default(0);
            $table->text('question');
            $table->string('option_a');
            $table->string('option_b');
            $table->string('option_c');
            $table->string('option_d');
            $table->string('correct_option', 1)->default('a');
            $table->unsignedSmallInteger('points')->default(100);
            $table->timestamps();
        });

        Schema::create('badge_claims', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('satria_badge_id')->constrained('satria_badges')->cascadeOnDelete();
            $table->timestamp('claimed_at')->nullable();
            $table->timestamps();

            $table->unique(['user_id', 'satria_badge_id']);
        });

        Schema::create('game_scores', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('game', 32)->index();
            $table->unsignedInteger('score')->default(0);
            $table->timestamps();
        });

        $now = now();
        DB::table('satria_badges')->insert([
            [
                'slug' => 'gapura',
                'title' => 'Lencana Gerbang SATRIA',
                'location_name' => 'Gapura SMPN 1 Cipanas',
                'x' => -2,
                'z' => 13,
                'question' => 'SMP Negeri 1 Cipanas berada di kabupaten mana?',
                'option_a' => 'Kabupaten Cianjur',
                'option_b' => 'Kabupaten Bandung',
                'option_c' => 'Kabupaten Garut',
                'option_d' => 'Kabupaten Sukabumi',
                'correct_option' => 'a',
                'points' => 100,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'slug' => 'lapangan',
                'title' => 'Lencana Sportivitas',
                'location_name' => 'Lapangan SATRIA',
                'x' => -34,
                'z' => 12,
                'question' => 'Berapa jumlah pemain inti dalam satu tim bola basket di lapangan?',
                'option_a' => '4 orang',
                'option_b' => '5 orang',
                'option_c' => '6 orang',
                'option_d' => '11 orang',
                'correct_option' => 'b',
                'points' => 100,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'slug' => 'passus',
                'title' => 'Lencana Kedisiplinan',
                'location_name' => 'Ruang PASSUS',
                'x' => 31,
                'z' => -10,
                'question' => 'Apa kepanjangan dari PASSUS di lingkungan ekstrakurikuler sekolah?',
                'option_a' => 'Pasukan Seni Sekolah',
                'option_b' => 'Pasukan Khusus',
                'option_c' => 'Panitia Siswa Umum',
                'option_d' => 'Persatuan Siswa Sains',
                'correct_option' => 'b',
                'points' => 100,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'slug' => 'media',
                'title' => 'Lencana Literasi Digital',
                'location_name' => 'Ruang Media Center',
                'x' => 15,
                'z' => -27,
                'question' => 'Sikap yang tepat saat menerima informasi baru di internet adalah...',
                'option_a' => 'Langsung sebarkan ke semua grup',
                'option_b' => 'Cek kebenaran sumbernya terlebih dahulu',
                'option_c' => 'Percaya jika banyak yang suka',
                'option_d' => 'Hapus tanpa membaca judulnya',
                'correct_option' => 'b',
                'points' => 100,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'slug' => 'gazebo',
                'title' => 'Lencana Peduli Lingkungan',
                'location_name' => 'Gazebo Taman',
                'x' => 15,
                'z' => -20,
                'question' => 'Proses tumbuhan hijau membuat makanan dengan bantuan cahaya matahari disebut...',
                'option_a' => 'Respirasi',
                'option_b' => 'Fotosintesis',
                'option_c' => 'Evaporasi',
                'option_d' => 'Fermentasi',
                'correct_option' => 'b',
                'points' => 100,
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'slug' => 'lab-biologi',
                'title' => 'Lencana Peneliti Muda',
                'location_name' => 'Lab. IPA Biologi',
                'x' => 35,
                'z' => -1,
                'question' => 'Alat laboratorium yang digunakan untuk mengamati benda berukuran sangat kecil (mikroskopis) adalah...',
                'option_a' => 'Teleskop',
                'option_b' => 'Termometer',
                'option_c' => 'Mikroskop',
                'option_d' => 'Barometer',
                'correct_option' => 'c',
                'points' => 100,
                'created_at' => $now,
                'updated_at' => $now,
            ],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('game_scores');
        Schema::dropIfExists('badge_claims');
        Schema::dropIfExists('satria_badges');
    }
};
