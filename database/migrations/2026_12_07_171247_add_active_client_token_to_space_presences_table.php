<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('space_presences', function (Blueprint $table) {
            $table->string('active_client_token', 32)->nullable()->after('user_id');
        });
    }

    public function down(): void
    {
        Schema::table('space_presences', function (Blueprint $table) {
            $table->dropColumn('active_client_token');
        });
    }
};
