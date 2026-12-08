<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('passus_photos', function (Blueprint $table): void {
            $table->id();
            $table->string('title');
            $table->string('caption')->nullable();
            $table->string('image_url');
            $table->timestamps();
        });

        $now = now();
        DB::table('trophies')->insert([
            [
                'title' => 'Lomba Formasi Pengibaran Bendera (LFPB)',
                'rank' => 'Juara 1 Utama',
                'level' => 'Provinsi Jawa Barat',
                'year' => '2025',
                'description' => 'Tim Inti PASSUS SMPN 1 Cipanas tampil dengan formasi terbaik.',
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'title' => 'LKBB Satria Muda Nusantara',
                'rank' => 'Juara 2 Madya',
                'level' => 'Priangan Barat',
                'year' => '2025',
                'description' => 'Penghargaan kekompakan langkah tegap dan variasi barisan.',
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'title' => 'Danton Terbaik LKBB Pelajar SMP',
                'rank' => 'Best Danton 1',
                'level' => 'Kabupaten Cianjur',
                'year' => '2024',
                'description' => 'Komandan pleton terbaik dengan suara lantang dan aba-aba presisi.',
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'title' => 'Piala Bergilir Paskibra Cianjur',
                'rank' => 'Juara Umum',
                'level' => 'Kabupaten Cianjur',
                'year' => '2024',
                'description' => 'Meraih poin akumulasi tertinggi dari seluruh kategori lomba.',
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'title' => 'Kostum & Atribut Terbaik PASSUS',
                'rank' => 'Best Costume',
                'level' => 'Provinsi Jawa Barat',
                'year' => '2023',
                'description' => 'Kerapian atribut seragam dan kebersihan perlengkapan pleton.',
                'created_at' => $now,
                'updated_at' => $now,
            ],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('passus_photos');
    }
};
