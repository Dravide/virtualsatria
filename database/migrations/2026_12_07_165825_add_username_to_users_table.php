<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Str;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('username')->nullable()->after('name');
            $table->string('email')->nullable()->change();
        });

        $used = [];
        DB::table('users')->orderBy('id')->get(['id', 'email', 'name'])->each(function ($user) use (&$used): void {
            $base = $user->email
                ? Str::before($user->email, '@')
                : Str::slug($user->name, '_');
            $base = Str::lower(preg_replace('/[^a-zA-Z0-9_.-]/', '', $base) ?: "user_{$user->id}");

            $candidate = $base;
            $suffix = 1;
            while (in_array($candidate, $used, true)) {
                $candidate = "{$base}_{$suffix}";
                $suffix++;
            }
            $used[] = $candidate;

            DB::table('users')
                ->where('id', $user->id)
                ->update(['username' => $candidate]);
        });

        Schema::table('users', function (Blueprint $table) {
            $table->unique('username');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['username']);
            $table->dropColumn('username');
        });
    }
};
