<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('focus_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('task_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('course_id')->nullable()->constrained()->nullOnDelete();
            $table->string('kind', 16);
            $table->string('state', 16);
            $table->boolean('study')->default(false);
            $table->unsignedInteger('duration_seconds');
            $table->unsignedInteger('remaining_seconds')->nullable();
            $table->timestampTz('ends_at')->nullable();
            $table->timestampTz('finished_at')->nullable();
            $table->timestampsTz();
            $table->index(['user_id', 'id']);
            $table->index(['user_id', 'finished_at']);
            $table->foreign(['user_id', 'task_id'], 'focus_task_owner_fk')->references(['user_id', 'id'])->on('tasks')->deferrable()->initiallyImmediate(false);
            $table->foreign(['user_id', 'course_id'], 'focus_course_owner_fk')->references(['user_id', 'id'])->on('courses')->deferrable()->initiallyImmediate(false);
        });
        DB::statement("CREATE UNIQUE INDEX focus_one_active_per_user ON focus_sessions (user_id) WHERE state IN ('running', 'paused')");
        DB::statement("ALTER TABLE focus_sessions ADD CONSTRAINT focus_valid_kind CHECK (
            (kind = 'focus' AND duration_seconds BETWEEN 60 AND 10800)
            OR (kind IN ('short_break', 'long_break') AND duration_seconds BETWEEN 60 AND 3600 AND NOT study AND task_id IS NULL AND course_id IS NULL)
        )");
        DB::statement("ALTER TABLE focus_sessions ADD CONSTRAINT focus_valid_state CHECK (
            (state = 'running' AND ends_at IS NOT NULL AND remaining_seconds IS NULL AND finished_at IS NULL)
            OR (state = 'paused' AND ends_at IS NULL AND remaining_seconds IS NOT NULL AND remaining_seconds BETWEEN 1 AND duration_seconds AND finished_at IS NULL)
            OR (state IN ('completed', 'cancelled') AND ends_at IS NULL AND remaining_seconds IS NULL AND finished_at IS NOT NULL)
        )");
    }

    public function down(): void
    {
        Schema::dropIfExists('focus_sessions');
    }
};
