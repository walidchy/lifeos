<?php

namespace App\Support;

use Illuminate\Validation\Rule;

final class Resources
{
    public const MAP = [
        'categories' => 'categories', 'tags' => 'tags', 'tasks' => 'tasks', 'events' => 'calendar_events',
        'projects' => 'projects', 'milestones' => 'milestones', 'accounts' => 'financial_accounts',
        'transactions' => 'financial_transactions', 'budgets' => 'budgets', 'subscriptions' => 'recurring_expenses',
        'savings' => 'savings_goals', 'habits' => 'habits', 'academic-years' => 'academic_years',
        'semesters' => 'semesters', 'professors' => 'professors', 'courses' => 'courses',
        'classes' => 'class_schedules', 'assignments' => 'assignments', 'exams' => 'exams',
        'grades' => 'grades', 'study-sessions' => 'study_sessions', 'goals' => 'goals',
        'goal-milestones' => 'goal_milestones', 'journal' => 'journal_entries', 'notes' => 'knowledge_notes',
    ];

    public const MODULES = ['tasks', 'calendar', 'projects', 'finance', 'habits', 'education', 'goals', 'journal', 'analytics'];
    public const CATEGORY_MODULES = ['tasks', 'calendar', 'projects', 'finance', 'habits', 'goals', 'notes'];
    public const WIDGETS = ['tasks', 'habits', 'calendar', 'finance', 'projects', 'education', 'goals', 'activity'];
    public const TASK_STATUSES = ['todo', 'in_progress', 'completed', 'cancelled'];
    public const CURRENCIES = ['MAD', 'EUR', 'USD'];

    public static function rules(string $resource, int $user, ?int $id = null): array
    {
        $owned = fn (string $table) => Rule::exists($table, 'id')->where('user_id', $user);
        $link = fn (string $table, bool $required = false) => [$required ? 'required' : 'nullable', 'integer', $owned($table)];
        $category = fn (string $module) => ['nullable', 'integer', $owned('categories')->where('module', $module)];
        $unique = fn (string $column) => Rule::unique(self::MAP[$resource], $column)->where('user_id', $user)->ignore($id);
        $named = ['title' => 'required|string|max:160', 'description' => 'nullable|string|max:24000'];
        $date = 'nullable|date_format:Y-m-d';
        $requiredDate = 'required|date_format:Y-m-d';
        $rangeNamed = $id ? ['title' => 'sometimes|'.$named['title']] + $named : $named;
        $rangeDate = $id ? 'sometimes|'.$requiredDate : $requiredDate;
        $time = 'nullable|date_format:H:i';
        $recurrence = 'nullable|in:daily,weekly,monthly,yearly';
        $reminder = 'nullable|integer|min:0|max:10080';
        $priority = 'sometimes|in:low,medium,high,urgent';
        $links = ['links' => 'nullable|array|max:15', 'links.*' => 'required|url:http,https|max:1024'];
        $tags = ['tag_ids' => 'sometimes|array|max:25', 'tag_ids.*' => ['integer', 'distinct', $owned('tags')]];
        $currency = 'required|in:'.implode(',', self::CURRENCIES);
        $money = 'required|integer|min:1|max:1000000000000';
        $due = ['due_on' => $date];
        $course = ['course_id' => $link('courses', true)];
        $deadline = $named + $course + ['due_on' => $requiredDate, 'due_time' => $time, 'completed' => 'sometimes|boolean', 'remind_minutes' => $reminder];
        return match ($resource) {
            'categories' => ['name' => ['required', 'string', 'max:80', $unique('name')->where('module', request('module'))], 'module' => 'required|in:'.implode(',', self::CATEGORY_MODULES), 'color' => 'sometimes|regex:/^#[a-fA-F0-9]{6}$/'],
            'tags' => ['name' => ['required', 'string', 'max:80', $unique('name')], 'color' => 'sometimes|regex:/^#[a-fA-F0-9]{6}$/'],
            'tasks' => $named + $due + $tags + [
                'category_id' => $category('tasks'), 'project_id' => $link('projects'), 'course_id' => $link('courses'),
                'goal_id' => $link('goals'), 'parent_id' => $link('tasks'), 'status' => 'sometimes|in:'.implode(',', self::TASK_STATUSES),
                'priority' => $priority, 'due_time' => $time, 'position' => 'sometimes|integer|min:0|max:2147483647',
                'recurrence' => $recurrence, 'remind_minutes' => $reminder, 'archived' => 'sometimes|boolean',
            ],
            'events' => $named + [
                'category_id' => $category('calendar'), 'starts_at' => 'required|date', 'ends_at' => 'nullable|date|after_or_equal:starts_at',
                'all_day' => 'sometimes|boolean', 'timezone' => 'sometimes|timezone', 'recurrence' => $recurrence, 'remind_minutes' => $reminder,
            ],
            'projects' => $rangeNamed + $links + ['category_id' => $category('projects'), 'start_on' => $date, 'due_on' => $date, 'status' => 'sometimes|in:planned,active,completed,archived', 'priority' => $priority],
            'milestones', 'goal-milestones' => $named + $due + [
                ($resource === 'milestones' ? 'project_id' : 'goal_id') => $link($resource === 'milestones' ? 'projects' : 'goals', true),
                'completed' => 'sometimes|boolean',
            ],
            'accounts' => $named + ['kind' => 'required|in:cash,bank', 'currency' => $currency, 'opening_minor' => 'sometimes|integer|between:-1000000000000,1000000000000'],
            'transactions' => $named + [
                'account_id' => $link('financial_accounts', true), 'destination_id' => $link('financial_accounts'),
                'category_id' => $category('finance'), 'kind' => 'required|in:income,expense,transfer',
                'amount_minor' => $money, 'occurred_on' => $requiredDate,
            ],
            'budgets' => [
                'category_id' => $link('categories', true), 'currency' => $currency, 'month_on' => 'required|date_format:Y-m-01',
                'amount_minor' => $money,
            ],
            'subscriptions' => $named + [
                'account_id' => $link('financial_accounts', true), 'category_id' => $category('finance'),
                'amount_minor' => $money, 'due_on' => $requiredDate, 'recurrence' => 'required|in:daily,weekly,monthly,yearly', 'active' => 'sometimes|boolean',
            ],
            'savings' => $named + $due + ['currency' => $currency, 'target_minor' => $money, 'saved_minor' => 'sometimes|integer|min:0|max:1000000000000'],
            'habits' => $named + [
                'category_id' => $category('habits'), 'goal_id' => $link('goals'), 'kind' => 'sometimes|in:boolean,numeric',
                'target' => 'sometimes|numeric|min:0.01|max:9999999999', 'unit' => 'nullable|string|max:40', 'start_on' => $requiredDate,
                'status' => 'sometimes|in:active,paused,archived', 'remind_time' => $time,
                'frequency' => 'required|in:daily,weekly,custom', 'weekdays' => 'nullable|required_if:frequency,custom|array|min:1|max:7',
                'weekdays.*' => 'integer|between:1,7|distinct',
            ],
            'academic-years', 'semesters' => $rangeNamed + ['start_on' => $rangeDate, 'due_on' => $rangeDate]
                + ($resource === 'semesters' ? ['academic_year_id' => $id ? ['sometimes', ...$link('academic_years', true)] : $link('academic_years', true)] : []),
            'professors' => $named + ['email' => 'nullable|email|max:254'],
            'courses' => $named + $links + [
                'semester_id' => $link('semesters'), 'professor_id' => $link('professors'), 'weight' => 'sometimes|numeric|between:0.01,9999',
            ],
            'classes' => $named + $course + [
                'weekday' => 'required|integer|between:1,7', 'starts_time' => 'required|date_format:H:i',
                'ends_time' => 'required|date_format:H:i|after:starts_time', 'location' => 'nullable|string|max:160',
            ],
            'assignments', 'exams' => $deadline,
            'study-sessions' => $named + $course + ['due_on' => $requiredDate, 'minutes' => 'required|integer|between:1,1440', 'completed' => 'sometimes|boolean'],
            'grades' => $named + $course + [
                'score' => 'required|numeric|min:0|lte:maximum', 'maximum' => 'required|numeric|between:0.01,999999', 'weight' => 'sometimes|numeric|between:0.01,9999',
            ],
            'goals' => $named + $due + [
                'category_id' => $category('goals'), 'status' => 'sometimes|in:active,completed,archived', 'horizon' => 'sometimes|in:short,long',
                'target' => 'sometimes|numeric|min:0.01|max:9999999999', 'progress' => 'sometimes|numeric|min:0|max:9999999999',
                'unit' => 'nullable|string|max:40',
            ],
            'journal' => $named + $tags + [
                'entry_on' => ['required', 'date_format:Y-m-d', $unique('entry_on')],
                'mood' => 'nullable|in:great,good,neutral,low,difficult', 'achievements' => 'nullable|string|max:10000',
            ],
            'notes' => $rangeNamed + $tags + [
                'pinned' => 'sometimes|boolean',
                'category_id' => $category('notes'), 'course_id' => $link('courses'),
                'project_id' => $link('projects'), 'goal_id' => $link('goals'),
            ],
        };
    }
}
