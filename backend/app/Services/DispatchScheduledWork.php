<?php

namespace App\Services;

use App\Jobs\SendReminderEmail;
use App\Models\User;
use App\Notifications\WorkspaceReminder;
use App\Support\Resources;
use Carbon\CarbonImmutable as Date;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class DispatchScheduledWork
{
    public function __construct(private Records $records, private Calendar $calendar, private Finance $finance) {}

    public function run(): int
    {
        $failed = 0;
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
            foreach ($tasks as $row) {
                $last = $this->occurrences($id, 'tasks', $row->id)->max('occurrence_on');
                $from = ($last ? Date::parse($last, $now->timezone) : $anchor($row))->addDay();
                foreach (Recurrence::between($anchor($row), $row->recurrence, $from, min($today, $from->addDays(366))) as $date) {
                    $due = $date->toDateString();
                    $this->rememberOccurrence($id, 'tasks', $row->id, $due);
                    $record = $row->replicate(['series_id', 'occurrence_on', 'status', 'completed_at', 'recurrence'])->setTable('tasks');
                    $record->forceFill(['series_id' => $row->id, 'occurrence_on' => $due, 'status' => 'todo', 'due_on' => $due])->save();
                    $tags = DB::table('task_tag')->where('task_id', $row->id)->pluck('tag_id');
                    foreach ($tags as $tag) {
                        DB::table('task_tag')->insert(['task_id' => $record->id, 'tag_id' => $tag]);
                    }
                }
            }
            foreach ($this->records->query('subscriptions', $id)->where('active', true)->get() as $row) {
                $last = $this->occurrences($id, 'subscriptions', $row->id)->max('occurrence_on');
                $from = $last ? Date::parse($last, $now->timezone)->addDay() : $anchor($row);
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

    private function occurrences(int $user, string $source, int $id): Builder
    {
        return DB::table('recurrence_occurrences')->where([
            'user_id' => $user, 'source' => $source, 'source_id' => $id,
        ]);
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
        $modules = $user->preference?->modules ?? Resources::MODULES;
        $types = ['tasks' => 'tasks', 'exams' => 'education', 'assignments' => 'education', 'events' => 'calendar', 'habits' => 'habits', 'subscriptions' => 'finance', 'goal-milestones' => 'goals'];
        $sources = array_keys(array_filter($types, fn ($module) => in_array($module, $modules, true)));
        foreach ($this->calendar->events($user, $now->subDay()->startOfDay(), $now->addDays(7)->endOfDay(), $sources) as $event) {
            if ($event['completed']) {
                continue;
            }
            $from = Date::parse($event['starts_at'])->setTimezone($now->timezone);
            $minutes = $event['remind_minutes'] ?? match ($event['source']) {
                'exams', 'assignments', 'subscriptions', 'goal-milestones' => 1440,
                default => null,
            };
            if ($minutes === null || $now < $from->subMinutes($minutes) || $now > $from->addDay()) {
                continue;
            }
            $legacyKey = $event['source'] === 'tasks' && empty($event['projected']) ? 'event:tasks-'.$event['id'].'@lifeos:'.$event['starts_at'] : null;
            $checkInDay = $event['source'] === 'habits' ? $event['local_date'] : null;
            $this->deliver($user, 'event:'.$event['uid'].':'.$event['starts_at'], $event['title'], $event['source'], $event['id'], $legacyKey, $checkInDay);
        }
        if (in_array('finance', $modules, true)) {
            foreach ($this->finance->budgetHistory($user->id, $now->startOfMonth(), $now) as $budget) {
                foreach ([80, 100] as $threshold) {
                    if ($budget['spent_minor'] * 100 >= $budget['amount_minor'] * $threshold) {
                        $this->deliver($user, "budget:{$budget['id']}:$threshold", $budget['category']." budget reached $threshold%", 'budgets', $budget['id']);
                    }
                }
            }
        }
    }

    private function deliver(User $user, string $key, string $title, string $source, int $id, ?string $legacyKey = null, ?string $checkInDay = null): void
    {
        DB::transaction(function () use ($user, $key, $title, $source, $id, $legacyKey, $checkInDay) {
            if (! DB::table('users')->where('id', $user->id)->lockForUpdate()->first()) {
                return;
            }
            if ($legacyKey && $legacyKey !== $key && DB::table('reminders')->where(['user_id' => $user->id, 'delivery_key' => $legacyKey])->exists()) {
                return;
            }
            if ($checkInDay && DB::table('habit_completions')->where([
                'user_id' => $user->id, 'habit_id' => $id, 'occurrence_on' => $checkInDay, 'met_target' => true,
            ])->exists()) {
                return;
            }
            $added = DB::table('reminders')->insertOrIgnore(['user_id' => $user->id, 'delivery_key' => $key, 'delivered_at' => now(), 'created_at' => now(), 'updated_at' => now()]);
            if ($added) {
                $payload = ['title' => $title, 'source' => $source, 'record_id' => $id];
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
