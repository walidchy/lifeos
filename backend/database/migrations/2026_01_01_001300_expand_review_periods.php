<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE planner_entries DROP CONSTRAINT planner_valid_period');
        DB::statement('ALTER TABLE planner_entries ALTER COLUMN period TYPE varchar(5)');
        DB::statement("ALTER TABLE planner_entries ADD CONSTRAINT planner_valid_period CHECK (
            period = 'day' OR (priorities = '[]'::jsonb AND notes IS NULL AND (
                (period = 'week' AND EXTRACT(ISODOW FROM starts_on) = 1)
                OR (period = 'month' AND EXTRACT(DAY FROM starts_on) = 1)
                OR (period = 'year' AND EXTRACT(DOY FROM starts_on) = 1)
            ))
        )");
    }

    public function down(): void
    {
        if (DB::table('planner_entries')->whereIn('period', ['month', 'year'])->exists()) {
            throw new RuntimeException('Export and remove monthly and yearly review entries before rolling back this migration.');
        }
        DB::statement('ALTER TABLE planner_entries DROP CONSTRAINT planner_valid_period');
        DB::statement('ALTER TABLE planner_entries ALTER COLUMN period TYPE varchar(4)');
        DB::statement("ALTER TABLE planner_entries ADD CONSTRAINT planner_valid_period CHECK (
            period = 'day' OR (period = 'week' AND EXTRACT(ISODOW FROM starts_on) = 1 AND priorities = '[]'::jsonb AND notes IS NULL)
        )");
    }
};
