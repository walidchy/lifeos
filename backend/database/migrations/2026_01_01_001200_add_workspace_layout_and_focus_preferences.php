<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('user_preferences', function (Blueprint $table) {
            $table->jsonb('widget_sizes')->nullable();
            $table->unsignedSmallInteger('focus_goal_minutes')->nullable();
        });
        DB::statement("CREATE INDEX focus_running_due ON focus_sessions (ends_at) WHERE state = 'running'");
        DB::statement('ALTER TABLE user_preferences ADD CONSTRAINT focus_goal_bounds CHECK (focus_goal_minutes BETWEEN 1 AND 720)');
    }

    public function down(): void
    {
        DB::statement('DROP INDEX focus_running_due');
        DB::statement('ALTER TABLE user_preferences DROP CONSTRAINT focus_goal_bounds');
        Schema::table('user_preferences', function (Blueprint $table) {
            $table->dropColumn(['widget_sizes', 'focus_goal_minutes']);
        });
    }
};
