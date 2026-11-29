<?php

namespace App\Services;

use App\Jobs\SendReminderEmail;
use App\Models\User;
use App\Notifications\WorkspaceReminder;
use Carbon\CarbonImmutable as Date;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DispatchScheduledWork
{
    public function __construct(private Records $records, private Calendar $calendar, private Finance $finance, private Planning $planning, private FocusTimer $focus) {}

    public function run(): int
    {
        $failed = 0;
        try {
            $this->focus->settleDue();
        } catch (\Throwable $error) {
            $failed++;
            report($error);
        }
        User::with('preference')->chunkById(100, function ($users) use (&$failed) {
            foreach ($users as $user) {
                try {
                    $now = Date::now($user->preference?->timezone ?? 'UTC');
                    $this->applyRecurrence($user, $now);
                    if ($user->preference?->reminders_enabled && ! $this->quiet($user, $now)) {
                        $this->notify($user, $now);
                    }
                } catch (\Throwable $error) {
                    $failed++;
                    report($error);
                }
            }
        });

        return $failed === 0 ? 0 : 1;
    }

    private function applyRecurrence(User $user, Date $now): void
    {
        $id = $user->id;
        DB::transaction(function () use ($id, $now) {
            if (! DB::table('users')->where('id', $id)->lockForUpdate()->first()) {
                return;
            }
            $today = $now->startOfDay();
            $anchor = fn ($row) => Date::parse($row->due_on, $now->timezone);
            $tasks = $this->records->query('tasks', $id)->whereNotNull('recurrence')->whereNotNull('due_on')
                ->whereNull('series_id')->whereNull('archived_at')->where('status', '!=', 'cancelled')->get();
            $subscriptions = $this->records->query('subscriptions', $id)->where('active', true)->get();
            if ($tasks->isEmpty() && $subscriptions->isEmpty()) {
                return;
            }
            $latest = DB::table('recurrence_occurrences')->where('user_id', $id)
                ->whereIn('source', ['tasks', 'subscriptions'])->selectRaw('source, source_id, max(occurrence_on) AS last_date')
                ->groupBy('source', 'source_id')->get()->groupBy('source')->map->pluck('last_date', 'source_id');
            $lastTaskDates = $latest->get('tasks');
            $lastSubscriptionDates = $latest->get('subscriptions');
            $tagsByTask = null;
            foreach ($tasks as $row) {
                $last = $lastTaskDates?->get($row->id);
                $from = ($last ? Date::parse($last, $now->timezone) : $anchor($row))->addDay();
                foreach (Recurrence::between($anchor($row), $row->recurrence, $from, min($today, $from->addDays(366))) as $date) {
                    $due = $date->toDateString();
                    $this->rememberOccurrence($id, 'tasks', $row->id, $due);
                    $record = $row->replicate(['series_id', 'occurrence_on', 'status', 'completed_at', 'recurrence'])->setTable('tasks');
                    $record->forceFill(['series_id' => $row->id, 'occurrence_on' => $due, 'status' => 'todo', 'due_on' => $due])->save();
                    $tagsByTask ??= DB::table('task_tag')->whereIn('task_id', $tasks->pluck('id'))->get()->groupBy('task_id');
                    $tags = $tagsByTask->get($row->id)?->pluck('tag_id')->all() ?? [];
                    DB::table('task_tag')->insert(array_map(fn ($tag) => ['task_id' => $record->id, 'tag_id' => $tag], $tags));
                }
            }
            foreach ($subscriptions as $row) {
                $last = $lastSubscriptionDates?->get($row->id);
                $from = $last ? Date::parse($last, $now->timezone)->addDay() : $anchor($row);
                if ($row->charges_resume_on) {
                    $from = max($from, Date::parse($row->charges_resume_on, $now->timezone));
                }
                foreach (Recurrence::between($anchor($row), $row->recurrence, $from, min($today, $from->addDays(366))) as $date) {
                    $this->rememberOccurrence($id, 'subscriptions', $row->id, $date->toDateString());
                    DB::table('financial_transactions')->insertOrIgnore([
                        'user_id' => $id, 'recurring_expense_id' => $row->id, 'account_id' => $row->account_id,
                        'title' => $row->title, 'category_id' => $row->category_id, 'amount_minor' => $row->amount_minor,
                        'kind' => 'expense', 'occurred_on' => $date->toDateString(), 'created_at' => now(), 'updated_at' => now(),
                    ]);
                }
            }
        });
    }

    private function rememberOccurrence(int $user, string $source, int $id, string $day): void
    {
        DB::table('recurrence_occurrences')->insert([
            'user_id' => $user, 'source' => $source, 'source_id' => $id, 'occurrence_on' => $day,
        ]);
    }

    private function quiet(User $user, Date $now): bool
    {
        $start = substr($user->preference->quiet_start ?? '', 0, 5);
        $end = substr($user->preference->quiet_end ?? '', 0, 5);
        $time = $now->format('H:i');

        return $start && $end && $start !== $end && ($start < $end ? $time >= $start && $time < $end : $time >= $start || $time < $end);
    }

    private function notify(User $user, Date $now): void
    {
        $sources = array_intersect($this->calendar->enabledSources($user), ['tasks', 'exams', 'assignments', 'events', 'habits', 'projects', 'subscriptions', 'goal-milestones']);
        foreach ($this->calendar->events($user, $now->subDay()->startOfDay(), $now->addDays(7)->endOfDay(), $sources) as $event) {
            if ($event['completed']) {
                continue;
            }
            $from = Date::parse($event['starts_at'])->setTimezone($now->timezone);
            $minutes = $event['remind_minutes'] ?? match ($event['source']) {
                'exams', 'assignments', 'projects', 'subscriptions', 'goal-milestones' => 1440,
                default => null,
            };
            if ($minutes === null || $now < $from->subMinutes($minutes) || $now > $from->addDay()) {
                continue;
            }
            $legacyKey = $event['source'] === 'tasks' && empty($event['projected']) ? 'event:tasks-'.$event['id'].'@lifeos:'.$event['starts_at'] : null;
            $checkInDay = $event['source'] === 'habits' ? $event['local_date'] : null;
            $this->deliver($user, 'event:'.$event['uid'].':'.$event['starts_at'], [
                'title' => $event['title'], 'source' => $event['source'], 'record_id' => $event['id'],
            ], $legacyKey, $checkInDay);
        }
        if (in_array('subscriptions', $sources, true)) {
            foreach ($this->finance->budgetHistory($user->id, $now->startOfMonth(), $now) as $budget) {
                foreach ([80, 100] as $threshold) {
                    if ($budget['spent_minor'] * 100 >= $budget['amount_minor'] * $threshold) {
                        $this->deliver($user, "budget:{$budget['id']}:$threshold", [
                            'title' => $budget['category']." budget reached $threshold%", 'source' => 'budgets', 'record_id' => $budget['id'],
                        ]);
                    }
                }
            }
        }
        if ($now->hour >= 9) {
            $this->weeklyReview($user, $now);
        }
    }

    private function weeklyReview(User $user, Date $now): void
    {
        $start = $now->startOfWeek(CarbonInterface::MONDAY)->subWeek();
        $next = $start->addWeek();
        $key = 'weekly-review:'.$start->toDateString();
        if (DB::table('reminders')->where(['user_id' => $user->id, 'delivery_key' => $key])->exists()) {
            return;
        }
        $activity = DB::table('activity_logs')->where('user_id', $user->id)->where('created_at', '>=', $start->utc())->where('created_at', '<', $next->utc())->exists()
            || DB::table('habit_completions')->where('user_id', $user->id)->whereBetween('occurrence_on', [$start->toDateString(), $next->subDay()->toDateString()])->exists()
            || DB::table('focus_sessions')->where('user_id', $user->id)->where('study', true)->where(fn ($q) => $q
                ->whereBetween('finished_at', [$start->utc(), $next->subSecond()->utc()])->orWhereBetween('ends_at', [$start->utc(), $next->subSecond()->utc()]))->exists();
        if ($activity) {
            $report = $this->planning->review($user, $start, $now->startOfDay(), 'week');
            $this->deliver($user, $key, [
                'title' => 'Weekly review ready', 'source' => 'weekly-review', 'week_start' => $start->toDateString(),
                'summary' => [
                    'tasks' => $report['completed_count'], 'habits' => $report['habits_done'],
                    'logged_study' => $report['study_minutes'], 'timed_study' => $report['timed_study_minutes'],
                ],
            ]);
        }
    }

    private function deliver(User $user, string $key, array $payload, ?string $legacyKey = null, ?string $checkInDay = null): void
    {
        DB::transaction(function () use ($user, $key, $payload, $legacyKey, $checkInDay) {
            if (! DB::table('users')->where('id', $user->id)->lockForUpdate()->first()) {
                return;
            }
            if ($legacyKey && $legacyKey !== $key && DB::table('reminders')->where(['user_id' => $user->id, 'delivery_key' => $legacyKey])->exists()) {
                return;
            }
            if ($checkInDay && DB::table('habit_completions')->where([
                'user_id' => $user->id, 'habit_id' => $payload['record_id'], 'occurrence_on' => $checkInDay, 'met_target' => true,
            ])->exists()) {
                return;
            }
            $added = DB::table('reminders')->insertOrIgnore(['user_id' => $user->id, 'delivery_key' => $key, 'delivered_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
            if ($added) {
                $notice = new WorkspaceReminder($payload);
                $notice->id = (string) Str::uuid();
                $user->notify($notice);
                if ($user->preference?->email_notifications && config('lifeos.mail_enabled')) {
                    SendReminderEmail::dispatch($notice->id)->afterCommit();
                }
            }
        });
    }
}
