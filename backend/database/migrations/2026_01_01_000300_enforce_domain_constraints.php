<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    private const OWNED_LINKS = [
        'tasks' => ['parent_id' => 'tasks', 'series_id' => 'tasks', 'project_id' => 'projects', 'course_id' => 'courses', 'goal_id' => 'goals'],
        'financial_transactions' => ['account_id' => 'financial_accounts', 'destination_id' => 'financial_accounts', 'recurring_expense_id' => 'recurring_expenses'],
        'recurring_expenses' => ['account_id' => 'financial_accounts'],
        'milestones' => ['project_id' => 'projects'],
        'goal_milestones' => ['goal_id' => 'goals'],
        'goal_progress' => ['goal_id' => 'goals'],
        'habits' => ['goal_id' => 'goals'],
        'habit_schedules' => ['habit_id' => 'habits'],
        'habit_completions' => ['habit_id' => 'habits'],
        'semesters' => ['academic_year_id' => 'academic_years'],
        'courses' => ['semester_id' => 'semesters', 'professor_id' => 'professors'],
        'class_schedules' => ['course_id' => 'courses'],
        'assignments' => ['course_id' => 'courses'],
        'exams' => ['course_id' => 'courses'],
        'grades' => ['course_id' => 'courses'],
        'study_sessions' => ['course_id' => 'courses'],
    ];

    private const CATEGORIES = ['tasks', 'calendar_events', 'financial_transactions', 'budgets', 'recurring_expenses', 'projects', 'goals', 'habits'];

    private const CHECKS = [
        'financial_transactions' => [
            'positive_amount' => 'amount_minor > 0',
            'transfer_accounts' => "(kind IN ('income', 'expense') AND destination_id IS NULL) OR (kind = 'transfer' AND destination_id IS NOT NULL AND destination_id <> account_id AND category_id IS NULL)",
        ],
        'budgets' => ['budget_amount_and_month' => 'amount_minor > 0 AND EXTRACT(DAY FROM month_on) = 1'],
        'recurring_expenses' => ['positive_recurring_amount' => 'amount_minor > 0'],
        'savings_goals' => ['savings_amounts' => 'target_minor > 0 AND saved_minor >= 0'],
        'habits' => ['positive_habit_target' => 'target > 0'],
        'habit_completions' => ['positive_completion' => 'value > 0'],
        'grades' => ['grade_bounds' => 'score >= 0 AND score <= maximum AND maximum > 0 AND weight > 0'],
        'calendar_events' => ['event_bounds' => 'ends_at IS NULL OR ends_at >= starts_at'],
    ];

    private function links(): array
    {
        $links = self::OWNED_LINKS;
        foreach (self::CATEGORIES as $table) {
            $links[$table]['category_id'] = 'categories';
        }

        return $links;
    }

    private function targets(): array
    {
        return array_unique(array_merge(...array_map('array_values', array_values($this->links()))));
    }

    public function up(): void
    {
        foreach ($this->targets() as $target) {
            DB::statement("ALTER TABLE $target ADD CONSTRAINT {$target}_owner_unique UNIQUE (user_id, id)");
        }
        foreach ($this->links() as $table => $links) {
            foreach ($links as $column => $target) {
                DB::statement("ALTER TABLE $table ADD CONSTRAINT {$table}_{$column}_owner_fk FOREIGN KEY (user_id, $column) REFERENCES $target (user_id, id) DEFERRABLE INITIALLY DEFERRED");
            }
        }
        foreach (self::CHECKS as $table => $checks) {
            foreach ($checks as $name => $expression) {
                DB::statement("ALTER TABLE $table ADD CONSTRAINT $name CHECK ($expression)");
            }
        }
    }

    public function down(): void
    {
        foreach (self::CHECKS as $table => $checks) {
            foreach (array_keys($checks) as $name) {
                DB::statement("ALTER TABLE $table DROP CONSTRAINT $name");
            }
        }
        foreach ($this->links() as $table => $links) {
            foreach (array_keys($links) as $column) {
                DB::statement("ALTER TABLE $table DROP CONSTRAINT {$table}_{$column}_owner_fk");
            }
        }
        foreach ($this->targets() as $target) {
            DB::statement("ALTER TABLE $target DROP CONSTRAINT {$target}_owner_unique");
        }
    }
};
