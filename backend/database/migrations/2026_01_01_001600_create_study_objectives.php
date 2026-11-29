<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('study_objectives', function (Blueprint $table): void {
            $table->foreignId('user_id');
            $table->foreignId('course_id');
            $table->date('starts_on');
            $table->unsignedSmallInteger('target_minutes');
            $table->primary(['user_id', 'starts_on', 'course_id']);
            $table->foreign(['user_id', 'course_id'])->references(['user_id', 'id'])->on('courses')->cascadeOnDelete();
            $table->index(['user_id', 'course_id']);
        });
        DB::statement('ALTER TABLE study_objectives ADD CONSTRAINT study_objectives_valid_week CHECK (EXTRACT(ISODOW FROM starts_on) = 1 AND target_minutes BETWEEN 1 AND 10080)');
    }

    public function down(): void
    {
        if (DB::table('study_objectives')->exists()) {
            throw new RuntimeException('Export and remove study objectives before rolling back this migration.');
        }
        Schema::dropIfExists('study_objectives');
    }
};
