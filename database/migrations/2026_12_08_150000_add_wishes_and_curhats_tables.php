<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('wishes', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $table->string('author_name', 120);
            $table->string('message', 240);
            $table->string('color', 20)->default('#F59E0B');
            $table->timestamps();
        });

        Schema::create('curhats', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('sender_name', 120);
            $table->boolean('is_anonymous')->default(false);
            $table->string('subject', 120);
            $table->text('message');
            $table->boolean('is_read')->default(false);
            $table->timestamps();
        });

        $now = now();
        DB::table('wishes')->insert([
            [
                'user_id' => null,
                'author_name' => 'OSIS SMPN 1 Cipanas',
                'message' => 'Semoga seluruh siswa lulus dengan nilai terbaik dan berakhlak mulia!',
                'color' => '#F59E0B',
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'user_id' => null,
                'author_name' => 'PASSUS SATRIA',
                'message' => 'Tetap kompak, disiplin, dan harumkan nama SMPN 1 Cipanas!',
                'color' => '#EC4899',
                'created_at' => $now,
                'updated_at' => $now,
            ],
            [
                'user_id' => null,
                'author_name' => 'Siswa Kelas 9',
                'message' => 'Semoga masuk SMA/SMK impian dan selalu ingat kenangan di Gazebo!',
                'color' => '#10B981',
                'created_at' => $now,
                'updated_at' => $now,
            ],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('curhats');
        Schema::dropIfExists('wishes');
    }
};
