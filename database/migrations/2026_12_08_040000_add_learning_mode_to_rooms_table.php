<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('rooms', function (Blueprint $table): void {
            $table->boolean('learning_mode_active')->default(false)->after('whiteboard_content');
            $table->string('learning_mode_type', 20)->default('board')->after('learning_mode_active');
            $table->json('learning_payload')->nullable()->after('learning_mode_type');
        });
    }

    public function down(): void
    {
        Schema::table('rooms', function (Blueprint $table): void {
            $table->dropColumn(['learning_mode_active', 'learning_mode_type', 'learning_payload']);
        });
    }
};
