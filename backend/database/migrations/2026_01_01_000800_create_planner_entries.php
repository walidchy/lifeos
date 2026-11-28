<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('planner_entries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->date('starts_on');
            $table->string('period', 4);
            $table->jsonb('priorities')->default('[]');
            $table->text('notes')->nullable();
            $table->text('reflection')->nullable();
            $table->timestampsTz();
            $table->unique(['user_id', 'period', 'starts_on']);
        });
        DB::statement("ALTER TABLE planner_entries ADD CONSTRAINT planner_valid_period CHECK (
            period = 'day' OR (period = 'week' AND EXTRACT(ISODOW FROM starts_on) = 1 AND priorities = '[]'::jsonb AND notes IS NULL)
        )");
        DB::statement("ALTER TABLE planner_entries ADD CONSTRAINT planner_priorities_count CHECK (
            CASE WHEN jsonb_typeof(priorities) = 'array' THEN jsonb_array_length(priorities) <= 3 ELSE false END
        )");
    }

    public function down(): void
    {
        Schema::dropIfExists('planner_entries');
    }
};
