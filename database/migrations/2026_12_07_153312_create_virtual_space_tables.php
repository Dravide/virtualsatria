<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('role')->default('siswa')->after('email');
            $table->string('avatar_color')->default('#FF85BB')->after('role');
        });

        Schema::create('rooms', function (Blueprint $table) {
            $table->id();
            $table->string('slug')->unique();
            $table->string('name');
            $table->string('layout_type');
            $table->unsignedInteger('capacity')->default(40);
            $table->boolean('door_locked')->default(false);
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });

        Schema::create('space_presences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('room_slug')->default('yard');
            $table->float('x')->default(0);
            $table->float('z')->default(10.5);
            $table->float('rot_y')->default(3.14159);
            $table->unsignedInteger('seat_id')->nullable();
            $table->boolean('mic_on')->default(false);
            $table->boolean('mic_allowed')->default(false);
            $table->boolean('hand_raised')->default(false);
            $table->string('sfu_session_id')->nullable();
            $table->string('sfu_track_name')->nullable();
            $table->timestamp('last_seen_at')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('space_presences');
        Schema::dropIfExists('rooms');

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['role', 'avatar_color']);
        });
    }
};
