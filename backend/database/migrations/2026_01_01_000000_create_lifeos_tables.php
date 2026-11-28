<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const TABLES = [
        'user_preferences', 'categories', 'tags', 'projects', 'goals', 'academic_years',
        'semesters', 'professors', 'courses', 'financial_accounts', 'tasks', 'calendar_events',
        'milestones', 'goal_milestones', 'goal_progress', 'recurring_expenses', 'financial_transactions',
        'budgets', 'savings_goals', 'habits', 'habit_schedules', 'habit_completions',
        'class_schedules', 'assignments', 'exams', 'grades', 'study_sessions', 'journal_entries',
        'task_tag', 'journal_entry_tag', 'reminders', 'activity_logs', 'notifications',
    ];

    private function owned(string $name, Closure $columns): void
    {
        Schema::create($name, function (Blueprint $table) use ($columns) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->index(['user_id', 'id']);
            $table->timestamps();
            $columns($table);
        });
    }

    public function up(): void
    {
        $this->owned('user_preferences', function (Blueprint $t) {
            $t->unique('user_id');
            $t->string('preferred_name')->nullable();
            $t->string('language', 5)->default('en');
            $t->string('timezone')->default('UTC');
            $t->char('currency', 3)->default('MAD');
            $t->text('intentions')->nullable();
            $t->json('modules')->nullable();
            $t->json('widgets')->nullable();
            $t->time('quiet_start')->nullable();
            $t->time('quiet_end')->nullable();
            $t->boolean('reminders_enabled')->default(true);
            $t->boolean('email_notifications')->default(false);
            $t->boolean('onboarded')->default(false);
            $t->decimal('grading_scale', 6, 2)->default(20);
        });
        foreach (['categories', 'tags'] as $table) {
            $this->owned($table, function (Blueprint $t) use ($table) {
                $t->string('name');
                $t->string('color', 7)->default('#267551');
                if ($table === 'categories') {
                    $t->string('module');
                    $t->unique(['user_id', 'module', 'name']);
                } else {
                    $t->unique(['user_id', 'name']);
                }
            });
        }
        $this->owned('projects', function (Blueprint $t) {
            $this->named($t);
            $this->category($t);
            $t->date('start_on')->nullable();
            $t->date('due_on')->nullable();
            $t->string('status')->default('active');
            $t->string('priority')->default('medium');
            $t->json('links')->nullable();
        });
        $this->owned('goals', function (Blueprint $t) {
            $this->named($t);
            $this->category($t);
            $t->string('status')->default('active');
            $t->string('horizon')->default('long');
            $t->date('due_on')->nullable();
            $t->decimal('target', 12, 2)->default(100);
            $t->decimal('progress', 12, 2)->default(0);
            $t->string('unit')->nullable();
        });
        $this->owned('academic_years', function (Blueprint $t) {
            $this->named($t);
            $t->date('start_on');
            $t->date('due_on');
        });
        $this->owned('semesters', function (Blueprint $t) {
            $this->named($t);
            $t->foreignId('academic_year_id')->constrained()->cascadeOnDelete();
            $t->date('start_on');
            $t->date('due_on');
        });
        $this->owned('professors', function (Blueprint $t) {
            $this->named($t);
            $t->string('email')->nullable();
        });
        $this->owned('courses', function (Blueprint $t) {
            $this->named($t);
            $t->foreignId('semester_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('professor_id')->nullable()->constrained()->nullOnDelete();
            $t->decimal('weight', 6, 2)->default(1);
            $t->json('links')->nullable();
        });
        $this->owned('financial_accounts', function (Blueprint $t) {
            $this->named($t);
            $t->string('kind');
            $t->char('currency', 3);
            $t->bigInteger('opening_minor')->default(0);
        });
        $this->owned('tasks', function (Blueprint $t) {
            $this->named($t);
            $this->category($t);
            foreach (['project', 'course', 'goal'] as $link) {
                $t->foreignId($link.'_id')->nullable()->constrained()->nullOnDelete();
            }
            $t->foreignId('parent_id')->nullable()->constrained('tasks')->nullOnDelete();
            $t->foreignId('series_id')->nullable()->constrained('tasks')->cascadeOnDelete();
            $t->date('occurrence_on')->nullable();
            $t->unique(['series_id', 'occurrence_on']);
            $t->string('status')->default('todo');
            $t->string('priority')->default('medium');
            $t->date('due_on')->nullable();
            $t->time('due_time')->nullable();
            $t->timestampTz('completed_at')->nullable();
            $t->timestampTz('archived_at')->nullable();
            $t->unsignedInteger('position')->default(0);
            $t->string('recurrence')->nullable();
            $t->unsignedInteger('remind_minutes')->nullable();
            $t->index(['user_id', 'due_on']);
        });
        $this->owned('calendar_events', function (Blueprint $t) {
            $this->named($t);
            $this->category($t);
            $t->timestampTz('starts_at');
            $t->timestampTz('ends_at')->nullable();
            $t->boolean('all_day')->default(false);
            $t->string('timezone')->default('UTC');
            $t->string('recurrence')->nullable();
            $t->unsignedInteger('remind_minutes')->nullable();
            $t->index(['user_id', 'starts_at']);
        });
        foreach (['milestones' => 'project', 'goal_milestones' => 'goal'] as $table => $parent) {
            $this->owned($table, function (Blueprint $t) use ($parent) {
                $this->named($t);
                $t->foreignId($parent.'_id')->constrained()->cascadeOnDelete();
                $t->date('due_on')->nullable();
                $t->boolean('completed')->default(false);
            });
        }
        $this->owned('goal_progress', function (Blueprint $t) {
            $t->foreignId('goal_id')->constrained()->cascadeOnDelete();
            $t->decimal('value', 12, 2);
        });
        $this->owned('recurring_expenses', function (Blueprint $t) {
            $this->named($t);
            $this->category($t);
            $t->foreignId('account_id')->constrained('financial_accounts')->cascadeOnDelete();
            $t->unsignedBigInteger('amount_minor');
            $t->date('due_on');
            $t->string('recurrence');
            $t->boolean('active')->default(true);
        });
        $this->owned('financial_transactions', function (Blueprint $t) {
            $this->named($t);
            $this->category($t);
            $t->foreignId('account_id')->constrained('financial_accounts')->cascadeOnDelete();
            $t->foreignId('destination_id')->nullable()->constrained('financial_accounts')->cascadeOnDelete();
            $t->foreignId('recurring_expense_id')->nullable()->constrained()->nullOnDelete();
            $t->string('kind');
            $t->unsignedBigInteger('amount_minor');
            $t->date('occurred_on');
            $t->unique(['recurring_expense_id', 'occurred_on']);
            $t->index(['user_id', 'occurred_on']);
        });
        $this->owned('budgets', function (Blueprint $t) {
            $t->foreignId('category_id')->constrained()->cascadeOnDelete();
            $t->char('currency', 3);
            $t->date('month_on');
            $t->unsignedBigInteger('amount_minor');
            $t->unique(['user_id', 'category_id', 'currency', 'month_on']);
        });
        $this->owned('savings_goals', function (Blueprint $t) {
            $this->named($t);
            $t->char('currency', 3);
            $t->unsignedBigInteger('target_minor');
            $t->unsignedBigInteger('saved_minor')->default(0);
            $t->date('due_on')->nullable();
        });
        $this->owned('habits', function (Blueprint $t) {
            $this->named($t);
            $this->category($t);
            $t->foreignId('goal_id')->nullable()->constrained()->nullOnDelete();
            $t->string('kind')->default('boolean');
            $t->decimal('target', 12, 2)->default(1);
            $t->string('unit')->nullable();
            $t->date('start_on');
            $t->string('status')->default('active');
            $t->time('remind_time')->nullable();
        });
        $this->owned('habit_schedules', function (Blueprint $t) {
            $t->foreignId('habit_id')->unique()->constrained()->cascadeOnDelete();
            $t->string('frequency');
            $t->json('weekdays')->nullable();
        });
        $this->owned('habit_completions', function (Blueprint $t) {
            $t->foreignId('habit_id')->constrained()->cascadeOnDelete();
            $t->date('occurrence_on');
            $t->decimal('value', 12, 2);
            $t->unique(['habit_id', 'occurrence_on']);
        });
        foreach (['class_schedules', 'assignments', 'exams', 'grades', 'study_sessions'] as $table) {
            $this->owned($table, function (Blueprint $t) use ($table) {
                $this->named($t);
                $t->foreignId('course_id')->constrained()->cascadeOnDelete();
                if ($table === 'class_schedules') {
                    $t->unsignedSmallInteger('weekday');
                    $t->time('starts_time');
                    $t->time('ends_time');
                    $t->string('location')->nullable();
                } elseif ($table === 'grades') {
                    $t->decimal('score', 8, 2);
                    $t->decimal('maximum', 8, 2);
                    $t->decimal('weight', 6, 2)->default(1);
                } else {
                    $t->date('due_on');
                    if ($table === 'study_sessions') {
                        $t->unsignedInteger('minutes');
                        $t->boolean('completed')->default(true);
                    } else {
                        $t->time('due_time')->nullable();
                        $t->boolean('completed')->default(false);
                        $t->unsignedInteger('remind_minutes')->nullable();
                    }
                    $t->index(['user_id', 'due_on']);
                }
            });
        }
        $this->owned('journal_entries', function (Blueprint $t) {
            $this->named($t);
            $t->date('entry_on');
            $t->string('mood')->nullable();
            $t->text('achievements')->nullable();
            $t->unique(['user_id', 'entry_on']);
        });
        foreach (['task_tag' => 'task', 'journal_entry_tag' => 'journal_entry'] as $table => $parent) {
            Schema::create($table, function (Blueprint $t) use ($parent) {
                $t->foreignId($parent.'_id')->constrained()->cascadeOnDelete();
                $t->foreignId('tag_id')->constrained()->cascadeOnDelete();
                $t->primary([$parent.'_id', 'tag_id']);
            });
        }
        $this->owned('reminders', function (Blueprint $t) {
            $t->string('delivery_key');
            $t->unique(['user_id', 'delivery_key']);
            $t->timestampTz('delivered_at');
        });
        $this->owned('activity_logs', function (Blueprint $t) {
            $t->string('resource');
            $t->unsignedBigInteger('resource_id');
            $t->string('action');
            $t->string('title')->nullable();
        });
        Schema::create('notifications', function (Blueprint $t) {
            $t->uuid('id')->primary();
            $t->string('type');
            $t->morphs('notifiable');
            $t->text('data');
            $t->timestamp('read_at')->nullable();
            $t->timestamps();
        });
    }

    private function named(Blueprint $table): void
    {
        $table->string('title');
        $table->text('description')->nullable();
    }

    private function category(Blueprint $table): void
    {
        $table->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
    }

    public function down(): void
    {
        foreach (array_reverse(self::TABLES) as $table) {
            Schema::dropIfExists($table);
        }
    }
};
