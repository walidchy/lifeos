<?php

namespace App\Services;

use App\Models\User;
use App\Support\Resources;
use Carbon\CarbonImmutable as Date;
use Illuminate\Support\Facades\DB;

class Planning
{
    public function __construct(private Records $records, private Calendar $calendar, private Habits $habits, private Finance $finance) {}

    public function entry(User $user, string $period, Date $start): array
    {
        $saved = DB::table('planner_entries')->where('user_id', $user->id)->where('period', $period)
            ->where('starts_on', $start->toDateString())->first(['priorities', 'notes', 'reflection']);

        return $saved ? array_replace((array) $saved, ['priorities' => json_decode($saved->priorities, true)]) :
            ['priorities' => [], 'notes' => null, 'reflection' => null];
    }

    public function save(User $user, string $period, Date $start, array $input): array
    {
        $entry = [
            'priorities' => $period === 'day' ? $input['priorities'] : [],
            'notes' => $period === 'day' ? ($input['notes'] ?? null) : null,
            'reflection' => $input['reflection'],
        ];
        $now = now();
        DB::table('planner_entries')->upsert([[
            'user_id' => $user->id, 'period' => $period, 'starts_on' => $start->toDateString(),
            ...$entry, 'priorities' => json_encode($entry['priorities'], JSON_THROW_ON_ERROR), 'created_at' => $now, 'updated_at' => $now,
        ]], ['user_id', 'period', 'starts_on'], ['priorities', 'notes', 'reflection', 'updated_at']);

        return $entry;
    }

    public function day(User $user, Date $start): array
    {
        $enabled = $this->calendar->enabledSources($user);
        $today = $this->calendar->events($user, $start, $start->endOfDay(), $enabled);
        $deadlineSources = array_intersect($enabled, ['tasks', 'exams', 'assignments', 'projects', 'milestones', 'goal-milestones']);
        $upcoming = $this->calendar->events($user, $start->addDay(), $start->addDays(7)->endOfDay(), $deadlineSources);
        $nextTasks = [];
        if (in_array('tasks', $enabled, true) && $start->isSameDay(Date::today($start->timezone))) {
            $nextTasks = $this->records->query('tasks', $user->id)->whereNull('archived_at')
                ->whereIn('status', ['todo', 'in_progress'])->where('due_on', '<=', $start->addDays(2)->toDateString())
                ->orderByRaw('CASE WHEN due_on < ? THEN 0 ELSE 1 END', [$start->toDateString()])
                ->orderByRaw("CASE priority WHEN 'urgent' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END")
                ->orderBy('due_on')->orderBy('id')->limit(3)->get(['id', 'title', 'due_on', 'priority']);
        }

        return [
            'timeline' => array_values(array_filter($today, fn ($item) => ! $item['all_day'] || in_array($item['source'], ['events', 'classes', 'study-sessions'], true))),
            'tasks' => array_values(array_filter($today, fn ($item) => $item['source'] === 'tasks')),
            'habits' => array_values(array_filter($today, fn ($item) => $item['source'] === 'habits')),
            'deadlines' => array_values(array_filter($upcoming, fn ($item) => ! $item['completed'])),
            'next_tasks' => $nextTasks,
        ];
    }

    public function week(User $user, Date $start, Date $today): array
    {
        $modules = $user->preference?->modules ?? Resources::MODULES;
        $until = min($start->addDays(6), $today);
        $bounds = [$start->utc(), $until->endOfDay()->utc()];
        $days = [$start->toDateString(), $until->toDateString()];
        $data = [
            'completed' => [], 'completed_count' => 0, 'missed' => [], 'missed_count' => 0, 'habits_done' => 0,
            'habits_scheduled' => 0, 'study_minutes' => 0, 'timed_study_minutes' => 0, 'finance' => [], 'goals' => [], 'suggestions' => [],
        ];
        if (in_array('tasks', $modules, true)) {
            $tasks = $this->records->query('tasks', $user->id);
            $completed = $tasks->clone()->whereBetween('completed_at', $bounds);
            $past = min($until, $today->subDay());
            $missed = $tasks->whereBetween('due_on', [$days[0], $past->toDateString()])
                ->where('status', '!=', 'cancelled')
                ->where(fn ($q) => $q->whereNull('completed_at')->orWhereRaw('timezone(?, completed_at)::date > due_on', [$start->timezone->getName()]));
            $data['completed_count'] = $completed->count();
            $data['completed'] = $completed->latest('completed_at')->latest('id')->limit(12)->get(['id', 'title', 'due_on']);
            $data['missed_count'] = $missed->count();
            $data['missed'] = $missed->orderBy('due_on')->orderBy('id')->limit(12)->get(['id', 'title', 'due_on']);
            if ($data['missed_count']) {
                $data['suggestions'][] = 'Replan missed deadlines before adding new commitments.';
            }
        }
        if (in_array('habits', $modules, true)) {
            $habits = $this->habits->reportDays($user, $start, $until->endOfDay());
            $data['habits_done'] = array_sum(array_column($habits, 'done'));
            $data['habits_scheduled'] = array_sum(array_column($habits, 'scheduled'));
            if ($data['habits_done'] < $data['habits_scheduled']) {
                $data['suggestions'][] = 'Pick a consistent time for the habit you missed most often.';
            }
        }
        if (in_array('education', $modules, true)) {
            $data['study_minutes'] = (int) $this->records->query('study-sessions', $user->id)
                ->where('completed', true)->whereBetween('due_on', $days)->sum('minutes');
            $completedBefore = min(Date::now('UTC'), $bounds[1]);
            $data['timed_study_minutes'] = (int) DB::table('focus_sessions')->where('user_id', $user->id)->where('kind', 'focus')->where('study', true)
                ->where(fn ($q) => $q->where('state', 'completed')->whereBetween('finished_at', $bounds)
                    ->orWhere(fn ($running) => $running->where('state', 'running')->whereBetween('ends_at', [$bounds[0], $completedBefore])))
                ->sum('duration_seconds') / 60;
            if (! $data['study_minutes'] && ! $data['timed_study_minutes']) {
                $data['suggestions'][] = 'Set aside one study session for next week.';
            }
        }
        if (in_array('finance', $modules, true)) {
            $data['finance'] = $this->finance->totals($user->id, $start, $until);
            if (array_filter($data['finance'], fn ($currency) => $currency['expense'] > $currency['income'])) {
                $data['suggestions'][] = 'Review currencies where expenses exceeded income this week.';
            }
            if (array_filter($this->finance->budgetHistory($user->id, $start, $until),
                fn ($budget) => $budget['spent_minor'] * 5 >= $budget['amount_minor'] * 4)) {
                $data['suggestions'][] = 'Check monthly budgets that reached at least 80 percent of their limit.';
            }
        }
        if (in_array('goals', $modules, true)) {
            $changes = DB::table('goal_progress')->where('user_id', $user->id)
                ->whereBetween('created_at', $bounds)->selectRaw('DISTINCT ON (goal_id) goal_id, value, created_at')
                ->orderBy('goal_id')->latest('created_at')->latest('id');
            $data['goals'] = DB::query()->fromSub($changes, 'progress')->join('goals', 'goals.id', '=', 'progress.goal_id')
                ->where('goals.user_id', $user->id)->latest('progress.created_at')->orderBy('goals.id')->limit(12)
                ->get(['goals.id', 'goals.title', 'goals.unit', 'progress.value']);
        }

        return $data;
    }
}
