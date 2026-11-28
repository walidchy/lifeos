<?php

namespace App\Services;

use App\Models\PersonalRecord;
use App\Support\Resources;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Arr;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Records
{
    public const TAG_PIVOTS = [
        'tasks' => ['task_tag', 'task_id'],
        'journal_entries' => ['journal_entry_tag', 'journal_entry_id'],
        'knowledge_notes' => ['knowledge_note_tag', 'knowledge_note_id'],
    ];

    public function query(string $resource, int $user): Builder
    {
        abort_unless(isset(Resources::MAP[$resource]), 404);

        return PersonalRecord::owned(Resources::MAP[$resource], $user);
    }

    public function matchText(Builder $query, string $term, array $columns): Builder
    {
        return $query->where(function (Builder $search) use ($term, $columns) {
            $grammar = $search->getQuery()->getGrammar();
            foreach ($columns as $column) {
                $search->orWhereRaw($grammar->wrap($column).' COLLATE pg_catalog.pg_c_utf8 ILIKE ?', ['%'.$term.'%']);
            }
        });
    }

    public function related(PersonalRecord $record): PersonalRecord
    {
        $this->relatedMany(collect([$record]));

        return $record;
    }

    /** Enrich a batch from one owner's resource query. */
    public function relatedMany(Collection $records): Collection
    {
        if ($records->isEmpty()) {
            return $records;
        }
        $first = $records->first();
        $table = $first->getTable();
        $user = $first->user_id;
        $ids = $records->pluck('id');
        $pivot = self::TAG_PIVOTS[$table] ?? null;
        if ($pivot) {
            $tags = DB::table($pivot[0])->whereIn($pivot[1], $ids)
                ->when($table === 'knowledge_notes', fn ($q) => $q->where('user_id', $user))
                ->orderBy('tag_id')->get()->groupBy($pivot[1]);
            foreach ($records as $record) {
                $record->setAttribute('tag_ids', isset($tags[$record->id]) ? $tags[$record->id]->pluck('tag_id')->all() : []);
            }
        }
        if ($table === 'knowledge_notes') {
            foreach (['categories' => 'category', 'courses' => 'course', 'projects' => 'project', 'goals' => 'goal'] as $resource => $link) {
                $linked = $records->pluck($link.'_id')->filter()->unique()->all();
                $names = $linked ? $this->query($resource, $user)->whereKey($linked)->pluck($resource === 'categories' ? 'name' : 'title', 'id') : collect();
                foreach ($records as $record) {
                    $record->setAttribute($link.'_title', $names->get($record->{$link.'_id'}));
                }
            }
        }
        if ($table === 'habits') {
            $schedules = PersonalRecord::owned('habit_schedules', $user)->whereIn('habit_id', $ids)->get()->keyBy('habit_id');
            foreach ($records as $record) {
                $record->setAttribute('frequency', $schedules->get($record->id)?->frequency ?? 'daily');
                $record->setAttribute('weekdays', $schedules->get($record->id)?->weekdays ?? []);
            }
        }
        if ($table === 'projects') {
            $counts = $this->query('tasks', $user)->whereIn('project_id', $ids)->whereNull('archived_at')->where('status', '!=', 'cancelled')
                ->selectRaw("project_id, count(*) AS total, count(*) filter (where status = 'completed') AS done")
                ->groupBy('project_id')->get()->keyBy('project_id');
            foreach ($records as $record) {
                $tasks = $counts->get($record->id);
                $record->setAttribute('progress', $tasks ? (int) round($tasks->done * 100 / $tasks->total) : 0);
            }
        }
        if (in_array($table, ['financial_transactions', 'recurring_expenses'], true)) {
            $accountIds = $records->pluck('account_id')->merge($records->pluck('destination_id'))->filter()->unique();
            $accounts = $this->query('accounts', $user)->whereKey($accountIds->all())->get(['id', 'title', 'currency'])->keyBy('id');
            foreach ($records as $record) {
                $account = $accounts->get($record->account_id);
                $record->setAttribute('currency', $account?->currency);
                $record->setAttribute('account_title', $account?->title);
                $record->setAttribute('destination_title', $accounts->get($record->destination_id)?->title);
            }
        }
        if ($table === 'budgets') {
            $categories = $this->query('categories', $user)->whereKey($records->pluck('category_id')->unique()->all())->pluck('name', 'id');
            foreach ($records as $record) {
                $record->setAttribute('category_title', $categories->get($record->category_id));
            }
        }
        if (in_array($table, ['class_schedules', 'assignments', 'exams', 'grades', 'study_sessions'], true)) {
            $courses = $this->query('courses', $user)->whereKey($records->pluck('course_id')->unique()->all())->pluck('title', 'id');
            foreach ($records as $record) {
                $record->setAttribute('course_title', $courses->get($record->course_id));
            }
        }

        return $records;
    }

    public function save(string $resource, int $user, array $input, ?int $id = null): PersonalRecord
    {
        return DB::transaction(function () use ($resource, $user, $input, $id) {
            $query = $this->query($resource, $user);
            // Serialize aggregate invariants and cross-record mutations per owner.
            DB::table('users')->where('id', $user)->lockForUpdate()->first();
            $record = $id === null ? $query->newModelInstance() : $query->lockForUpdate()->findOrFail($id);
            $record->forceFill(['user_id' => $user]);
            $attributes = Arr::except($input, ['tag_ids', 'frequency', 'weekdays', 'archived']);
            $this->normalize($resource, $user, $record, $attributes, $input);
            $changed = $record->forceFill($attributes)->isDirty('progress');
            $record->save();
            if ($resource === 'habits') {
                $schedule = PersonalRecord::owned('habit_schedules', $user)->where('habit_id', $record->id)->first()
                    ?? PersonalRecord::owned('habit_schedules', $user)->newModelInstance()->forceFill(['user_id' => $user, 'habit_id' => $record->id]);
                $schedule->forceFill([
                    'frequency' => $input['frequency'],
                    'weekdays' => $input['frequency'] === 'custom' ? $input['weekdays'] : null,
                ]);
                $scheduleChanged = $schedule->isDirty();
                $schedule->save();
                if (! $id || $scheduleChanged || $record->wasChanged(['start_on', 'target', 'status'])) {
                    $zone = DB::table('user_preferences')->where('user_id', $user)->value('timezone') ?? 'UTC';
                    $effective = $id ? CarbonImmutable::today($zone)->toDateString() : $record->start_on;
                    $active = ($record->status ?? 'active') === 'active';
                    if ($id) {
                        DB::table('habit_schedule_versions')->where('habit_id', $record->id)->where('effective_on', '>', $effective)->delete();
                    }
                    DB::table('habit_schedule_versions')->upsert([[
                        'user_id' => $user, 'habit_id' => $record->id, 'effective_on' => $effective,
                        'start_on' => $record->start_on, 'frequency' => $schedule->frequency,
                        'weekdays' => $schedule->weekdays === null ? null : json_encode($schedule->weekdays, JSON_THROW_ON_ERROR),
                        'target' => $record->target ?? 1, 'active' => $active,
                    ]], ['habit_id', 'effective_on'], ['start_on', 'frequency', 'weekdays', 'target', 'active']);
                }
            }
            $pivot = self::TAG_PIVOTS[$record->getTable()] ?? null;
            if ($pivot && array_key_exists('tag_ids', $input)) {
                DB::table($pivot[0])->where($pivot[1], $record->id)->delete();
                $owner = $resource === 'notes' ? ['user_id' => $user] : [];
                DB::table($pivot[0])->insert(array_map(fn ($tag) => [$pivot[1] => $record->id, 'tag_id' => $tag] + $owner, $input['tag_ids']));
            }
            if ($resource === 'goals' && ($changed || ! $id)) {
                DB::table('goal_progress')->insert([
                    'user_id' => $user, 'goal_id' => $record->id, 'value' => $record->fresh()->progress,
                    'created_at' => now(), 'updated_at' => now(),
                ]);
            }
            $this->log($user, $resource, $record, $id ? 'updated' : 'created');

            return $this->related($record->fresh());
        });
    }

    private function normalize(string $resource, int $user, PersonalRecord $record, array &$attributes, array $input): void
    {
        if ($resource === 'categories' && $record->exists) {
            $this->guard($record->module === $input['module'], 'module', 'The module of an existing category is fixed.');
        }
        if ($resource === 'tasks') {
            if (($input['status'] ?? null) === 'completed' && ! $record->completed_at) {
                $attributes['completed_at'] = now();
            }
            if (array_key_exists('archived', $input)) {
                $attributes['archived_at'] = $input['archived'] ? now() : null;
            }
            $parent = $input['parent_id'] ?? null;
            while ($parent) {
                $this->guard((int) $parent !== (int) $record->id, 'parent_id', 'A task cannot be its own ancestor.');
                $parent = $this->query('tasks', $user)->whereKey($parent)->value('parent_id');
            }
            $recurrence = array_key_exists('recurrence', $input) ? $input['recurrence'] : $record->recurrence;
            $due = array_key_exists('due_on', $input) ? $input['due_on'] : $record->due_on;
            $this->guard(! $recurrence || $due, 'due_on', 'Recurring tasks need a due date.');
            $this->guard(! $record->series_id || empty($input['recurrence']), 'recurrence', 'Set recurrence on the source task.');
        }
        if ($resource === 'goals' && ($input['status'] ?? null) === 'completed' && ! $record->completed_at) {
            $attributes['completed_at'] = now();
        }
        if ($resource === 'events') {
            $zone = $input['timezone'] ?? $record->timezone ?? 'UTC';
            foreach (['starts_at', 'ends_at'] as $field) {
                if (isset($attributes[$field])) {
                    $attributes[$field] = CarbonImmutable::parse($attributes[$field], $zone)->utc()->format('Y-m-d H:i:sP');
                }
            }
        }
        if ($resource === 'accounts' && $record->exists) {
            $this->guard($record->currency === $input['currency'], 'currency', 'The currency of an existing account is fixed.');
        }
        if ($resource === 'subscriptions' && $record->exists && ! $record->active && ! empty($input['active'])) {
            $zone = DB::table('user_preferences')->where('user_id', $user)->value('timezone') ?? 'UTC';
            $attributes['charges_resume_on'] = CarbonImmutable::today($zone)->toDateString();
        }
        if ($resource === 'transactions') {
            $destination = $input['destination_id'] ?? null;
            if ($input['kind'] === 'transfer') {
                $this->guard($destination && (int) $destination !== (int) $input['account_id'], 'destination_id', 'Choose a different destination account.');
                $currencies = $this->query('accounts', $user)->whereIn('id', [$input['account_id'], $destination])->distinct()->pluck('currency');
                $this->guard($currencies->count() === 1, 'destination_id', 'Both accounts must use the same currency.');
                $attributes['category_id'] = null;
            } else {
                $attributes['destination_id'] = null;
            }
        }
        if ($resource === 'budgets') {
            $this->guard($this->query('categories', $user)->whereKey($input['category_id'])->where('module', 'finance')->exists(), 'category_id', 'Choose a finance category.');
            $duplicate = $this->query('budgets', $user)->where(Arr::only($input, ['category_id', 'currency', 'month_on']))
                ->when($record->exists, fn ($q) => $q->whereKeyNot($record->id))->exists();
            $this->guard(! $duplicate, 'month_on', 'This category already has a budget for this currency and month.');
        }
        if ($resource === 'habits' && ($input['kind'] ?? $record->kind ?? 'boolean') === 'boolean') {
            $attributes['target'] = 1;
        }
        if (in_array($resource, ['projects', 'semesters', 'academic-years'], true)) {
            $start = array_key_exists('start_on', $input) ? $input['start_on'] : $record->start_on;
            $end = array_key_exists('due_on', $input) ? $input['due_on'] : $record->due_on;
            $this->guard($start === null || $end === null || $end >= $start, 'due_on', 'The due date must follow the start date.');

            if ($resource === 'semesters') {
                $year = $this->query('academic-years', $user)->findOrFail($input['academic_year_id'] ?? $record->academic_year_id);
                $this->guard($start >= $year->start_on, 'start_on', 'The semester must start within the academic year.');
                $this->guard($end <= $year->due_on, 'due_on', 'The semester must end within the academic year.');
            }
            if ($resource === 'academic-years' && $record->exists) {
                $semesters = $this->query('semesters', $user)->where('academic_year_id', $record->id);
                $this->guard(! (clone $semesters)->where('start_on', '<', $start)->exists(), 'start_on', 'The academic year must include the start of its semesters.');
                $this->guard(! $semesters->where('due_on', '>', $end)->exists(), 'due_on', 'The academic year must include the end of its semesters.');
            }
        }
    }

    private function guard(bool $condition, string $field, string $message): void
    {
        if (! $condition) {
            throw ValidationException::withMessages([$field => __($message)]);
        }
    }

    public function remove(string $resource, int $user, PersonalRecord $record): void
    {
        DB::transaction(function () use ($resource, $user, $record) {
            DB::table('users')->where('id', $user)->lockForUpdate()->first();
            if ($resource === 'accounts') {
                $used = $this->query('transactions', $user)->where(fn ($q) => $q->where('account_id', $record->id)->orWhere('destination_id', $record->id))->exists()
                    || $this->query('subscriptions', $user)->where('account_id', $record->id)->exists();
                $this->guard(! $used, 'account', 'Remove or move this account’s transactions and recurring expenses first.');
            }
            $record->delete();
            $this->log($user, $resource, $record, 'deleted');
        });
    }

    public function log(int $user, string $resource, PersonalRecord $record, string $action): void
    {
        DB::table('activity_logs')->insert([
            'user_id' => $user, 'resource' => $resource, 'resource_id' => $record->id,
            'action' => $action, 'title' => in_array($resource, ['journal', 'notes', 'transactions', 'accounts'], true) ? null : ($record->title ?? $record->name),
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }
}
