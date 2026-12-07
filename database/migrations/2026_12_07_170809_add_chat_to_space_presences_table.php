<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('space_presences', function (Blueprint $table) {
            $table->string('chat_message', 200)->nullable()->after('hand_raised');
            $table->timestamp('chat_expires_at')->nullable()->after('chat_message');
        });
    }

    public function down(): void
    {
        Schema::table('space_presences', function (Blueprint $table) {
            $table->dropColumn(['chat_message', 'chat_expires_at']);
        });
    }
};
