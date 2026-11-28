<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('calendar_events', function (Blueprint $table) {
            $table->char('ics_uid_hash', 64)->nullable();
            $table->unique(['user_id', 'ics_uid_hash']);
        });
    }

    public function down(): void
    {
        Schema::table('calendar_events', function (Blueprint $table) {
            $table->dropUnique(['user_id', 'ics_uid_hash']);
            $table->dropColumn('ics_uid_hash');
        });
    }
};
