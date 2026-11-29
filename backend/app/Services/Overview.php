<?php

namespace App\Services;

use App\Models\User;
use Carbon\CarbonImmutable as Date;
use Illuminate\Support\Facades\DB;

class Overview
{
    public function __construct(private Records $records, private Calendar $calendar, private Finance $finance, private Habits $habits, private Planning $planning, private FocusTimer $focus) {}

    public function dashboard(User $user, Date $today): array
    {
        $id = $user->id;
        $tasks = $this->records->query('tasks', $id)->whereNull('archived_at')->where('due_on', $today->toDateString())->where('status', '!=', 'cancelled');
        $taskCounts = $tasks->clone()->selectRaw("count(*) AS total, count(*) FILTER (WHERE status = 'completed') AS done")->first();
        $habits = $this->habits->summaries($user, $this->records->query('habits', $id)->where('status', 'active')->get())->where('scheduled_today', true)->values();
        $projects = $this->records->query('projects', $id)->where('status', 'active');
        $sources = array_intersect($this->calendar->enabledSources($user), ['exams', 'assignments', 'events', 'classes', 'milestones']);
        $events = $this->calendar->events($user, $today, $today->addDays(13)->endOfDay(), $sources);
        $deadlines = array_values(array_filter($events, fn ($event) => ! $event['completed'] && in_array($event['source'], ['exams', 'assignments'], true)));
        $upcoming = array_values(array_filter($events, fn ($event) => ! $event['completed'] && in_array($event['source'], ['events', 'classes', 'milestones'], true)));
        $date = $today->toDateString();
        $dayStart = $today->utc();
        $nextDay = $today->addDay()->utc();
        $todayEvents = array_values(array_filter($events, function (array $event) use ($date, $dayStart, $nextDay) {
            if ($event['completed']) {
                return false;
            }
            if ($event['all_day']) {
                return $event['local_date'] <= $date && ($event['local_end'] ?? $event['local_date']) >= $date;
            }
            $start = Date::parse($event['starts_at']);

            return $start < $nextDay && ($start >= $dayStart || ($event['ends_at'] && Date::parse($event['ends_at']) > $dayStart));
        }));

        return [
            'date' => $date, 'local_hour' => Date::now($today->timezone)->hour,
            'priorities' => $this->planning->entry($user, 'day', $today)['priorities'],
            'focus_seconds' => $this->focus->focusSecondsToday($user, $today),
            'unread_notifications' => $user->inboxNotifications()->whereNull('read_at')->count(),
            'tasks' => $this->records->relatedMany($tasks->clone()->orderBy('position')->orderBy('id')->limit(8)->get()),
            'task_count' => (int) $taskCounts->total, 'tasks_done' => (int) $taskCounts->done,
            'habits' => $habits, 'habits_done' => $habits->where('today_done', true)->count(),
            'events' => array_slice($upcoming, 0, 6), 'event_count' => count($upcoming), 'today_events' => $todayEvents,
            'projects' => $this->records->relatedMany($projects->clone()->latest('updated_at')->limit(5)->get()),
            'project_count' => $projects->count(), 'deadlines' => array_slice($deadlines, 0, 6),
            'goals' => $this->records->query('goals', $id)->where('status', 'active')->latest('updated_at')->limit(5)->get(),
            'activity' => DB::table('activity_logs')->where('user_id', $id)->latest('id')->limit(7)->get(['resource', 'resource_id', 'action', 'title', 'created_at']),
            'finance' => $this->finance->overview($id, $today),
        ];
    }

    public function reportRows(array $report, string $section): \Generator
    {
        $columns = ['section', 'date', 'period_end', 'tasks_due', 'tasks_completed', 'study_minutes', 'activity', 'habits_done', 'habits_scheduled', 'goals_completed',
            'currency', 'income_minor', 'expense_minor', 'budget_category', 'budget_minor', 'budget_spent_minor'];
        yield $columns;
        $empty = array_fill_keys($columns, '');
        if (in_array($section, ['all', 'productivity'], true)) {
            yield $this->csvRow($empty, [
                'section' => 'summary', 'date' => $report['from'], 'period_end' => $report['to'], 'tasks_due' => $report['tasks_due'],
                'tasks_completed' => $report['tasks_done'], 'study_minutes' => $report['study_minutes'], 'habits_done' => $report['habits_done'],
                'habits_scheduled' => $report['habits_scheduled'], 'goals_completed' => $report['goals_completed'],
                'activity' => array_sum(array_column($report['series'], 'activity')),
            ]);
        }
        foreach ($report['series'] as $row) {
            if (in_array($section, ['all', 'productivity'], true)) {
                yield $this->csvRow($empty, [
                    'section' => 'activity', 'date' => $row['date'], 'tasks_completed' => $row['tasks'], 'study_minutes' => $row['study_minutes'], 'activity' => $row['activity'],
                ]);
            }
            if (in_array($section, ['all', 'finance'], true)) {
                foreach ($row['finance'] as $currency => $finance) {
                    yield $this->csvRow($empty, [
                        'section' => 'finance', 'date' => $row['date'], 'currency' => $currency, 'income_minor' => $finance['income'], 'expense_minor' => $finance['expense'],
                    ]);
                }
            }
        }
        if (in_array($section, ['all', 'budgets'], true)) {
            foreach ($report['budgets'] as $budget) {
                yield $this->csvRow($empty, [
                    'section' => 'budget', 'date' => $budget['month_on'], 'currency' => $budget['currency'], 'budget_category' => $budget['category'],
                    'budget_minor' => $budget['amount_minor'], 'budget_spent_minor' => $budget['spent_minor'],
                ]);
            }
        }
    }

    private function csvRow(array $empty, array $values): array
    {
        return array_values(array_replace($empty, $values));
    }

    public function report(User $user, Date $today, string $period): array
    {
        [$from, $count, $step] = match ($period) {
            'week' => [$today->startOfWeek(), 7, 'day'],
            'year' => [$today->startOfYear(), 12, 'month'],
            default => [$today->startOfMonth(), (int) ceil($today->daysInMonth / 7), 'week'],
        };
        $id = $user->id;
        $until = match ($period) {
            'week' => $from->endOfWeek(),
            'year' => $from->endOfYear(),
            default => $from->endOfMonth(),
        };
        $localDates = [$from->toDateString(), $until->toDateString()];
        $through = min($until, Date::today($today->timezone)->endOfDay());
        $zone = $today->timezone->getName();
        $bounds = [$from->utc(), $through->utc()];
        $due = $this->records->query('tasks', $id)->whereBetween('due_on', $localDates)
            ->where(fn ($q) => $q->where('status', '!=', 'cancelled')->orWhereNotNull('completed_at'));
        $tasks = $due->clone()->count();
        $done = $due->clone()->where('completed_at', '<=', $through->utc())->count();
        $habits = $this->habits->reportDays($user, $from, $through);
        $completedTasks = $this->records->query('tasks', $id)->whereBetween('completed_at', $bounds)
            ->selectRaw('timezone(?, completed_at)::date AS day, count(*) AS amount', [$zone])->groupByRaw('1')->pluck('amount', 'day');
        $study = $this->records->query('study-sessions', $id)->where('completed', true)->whereBetween('due_on', [$localDates[0], $through->toDateString()])
            ->selectRaw('due_on, sum(minutes) AS amount')->groupBy('due_on')->pluck('amount', 'due_on');
        $activity = DB::table('activity_logs')->where('user_id', $id)->whereBetween('created_at', $bounds)
            ->selectRaw("timezone(?, created_at AT TIME ZONE 'UTC')::date AS day, count(*) AS amount", [$zone])->groupByRaw('1')->pluck('amount', 'day');
        $finance = $this->finance->totalsByDay($id, $from, $through);
        $series = [];
        for ($i = 0; $i < $count; $i++) {
            $left = match ($step) {
                'day' => $from->addDays($i),
                'week' => $from->addWeeks($i),
                default => $from->addMonths($i),
            };
            $right = min($until, match ($step) {
                'day' => $left->endOfDay(),
                'week' => $left->addDays(6)->endOfDay(),
                default => $left->endOfMonth(),
            });
            $bucket = ['date' => $left->toDateString(), 'tasks' => 0, 'study_minutes' => 0, 'activity' => 0, 'finance' => []];
            for ($cursor = $left; $cursor <= $right; $cursor = $cursor->addDay()) {
                $day = $cursor->toDateString();
                $bucket['tasks'] += (int) ($completedTasks[$day] ?? 0);
                $bucket['study_minutes'] += (int) ($study[$day] ?? 0);
                $bucket['activity'] += (int) ($activity[$day] ?? 0);
                foreach ($finance->get($day, []) as $entry) {
                    $bucket['finance'][$entry->currency] ??= ['income' => 0, 'expense' => 0];
                    $bucket['finance'][$entry->currency][$entry->kind] += (int) $entry->amount;
                }
            }
            $series[] = $bucket;
        }
        $completedGoals = $this->records->query('goals', $id)->whereBetween('completed_at', $bounds)->count();

        return [
            'period' => $period, 'from' => $localDates[0], 'to' => $localDates[1],
            'tasks_due' => $tasks, 'tasks_done' => $done, 'study_minutes' => array_sum(array_column($series, 'study_minutes')),
            'habits_done' => array_sum(array_column($habits, 'done')), 'habits_scheduled' => array_sum(array_column($habits, 'scheduled')), 'goals_completed' => $completedGoals,
            'budgets' => $through >= $from ? $this->finance->budgetHistory($id, $from, $through) : [], 'series' => $series,
        ];
    }

    public function grades(User $user): array
    {
        $scale = (float) ($user->preference?->grading_scale ?? 20);
        $averages = [];
        $simulation = [];
        $total = $weight = 0;
        $byCourse = $this->records->query('grades', $user->id)->get()->groupBy('course_id');
        foreach ($this->records->query('courses', $user->id)->orderBy('id')->get() as $course) {
            $grades = $byCourse->get($course->id);
            $assessmentWeight = (float) ($grades?->sum('weight') ?? 0);
            $weightedPoints = (float) ($grades?->sum(fn ($grade) => $grade->score / $grade->maximum * $grade->weight) ?? 0);
            $simulation[] = ['id' => $course->id, 'title' => $course->title, 'weight' => $assessmentWeight, 'points' => $weightedPoints];
            if (! $grades) {
                continue;
            }
            $score = $weightedPoints / $assessmentWeight * $scale;
            $total += $score * $course->weight;
            $weight += $course->weight;
            $averages[] = ['id' => $course->id, 'title' => $course->title, 'average' => round($score, 2)];
        }

        return ['average' => $weight ? round($total / $weight, 2) : null, 'scale' => $scale, 'courses' => $averages, 'simulation_courses' => $simulation];
    }
}
