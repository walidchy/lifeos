<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('tasks', fn (Blueprint $table) => $table->index(['user_id', 'completed_at']));
        Schema::table('goals', function (Blueprint $table) {
            $table->timestampTz('completed_at')->nullable();
            $table->index(['user_id', 'completed_at']);
        });
        DB::table('goals')->where('status', 'completed')->update(['completed_at' => DB::raw('coalesce(updated_at, created_at)')]);

        Schema::table('habit_completions', fn (Blueprint $table) => $table->boolean('met_target')->default(false));
        DB::statement('UPDATE habit_completions AS checkin SET met_target = checkin.value >= habit.target FROM habits AS habit WHERE checkin.habit_id = habit.id');

        Schema::create('habit_schedule_versions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('habit_id');
            $table->foreign(['user_id', 'habit_id'])->references(['user_id', 'id'])->on('habits')->cascadeOnDelete();
            $table->date('effective_on');
            $table->date('start_on');
            $table->string('frequency');
            $table->json('weekdays')->nullable();
            $table->decimal('target', 12, 2);
            $table->boolean('active');
            $table->unique(['habit_id', 'effective_on']);
        });
        DB::statement("INSERT INTO habit_schedule_versions (user_id, habit_id, effective_on, start_on, frequency, weekdays, target, active)
            SELECT h.user_id, h.id, h.start_on, h.start_on, coalesce(s.frequency, 'daily'), s.weekdays, h.target,
                h.status = 'active' OR h.start_on < (now() AT TIME ZONE coalesce(p.timezone, 'UTC'))::date
            FROM habits h LEFT JOIN habit_schedules s ON s.habit_id = h.id LEFT JOIN user_preferences p ON p.user_id = h.user_id");
        DB::statement("INSERT INTO habit_schedule_versions (user_id, habit_id, effective_on, start_on, frequency, weekdays, target, active)
            SELECT h.user_id, h.id, (now() AT TIME ZONE coalesce(p.timezone, 'UTC'))::date, h.start_on, coalesce(s.frequency, 'daily'), s.weekdays, h.target, false
            FROM habits h LEFT JOIN habit_schedules s ON s.habit_id = h.id LEFT JOIN user_preferences p ON p.user_id = h.user_id
            WHERE h.status <> 'active' AND h.start_on < (now() AT TIME ZONE coalesce(p.timezone, 'UTC'))::date");
    }

    public function down(): void
    {
        Schema::dropIfExists('habit_schedule_versions');
        Schema::table('habit_completions', fn (Blueprint $table) => $table->dropColumn('met_target'));
        Schema::table('tasks', fn (Blueprint $table) => $table->dropIndex(['user_id', 'completed_at']));
        Schema::table('goals', function (Blueprint $table) {
            $table->dropIndex(['user_id', 'completed_at']);
            $table->dropColumn('completed_at');
        });
    }
};
