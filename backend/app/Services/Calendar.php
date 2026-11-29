<?php

namespace App\Services;

use App\Models\User;
use App\Support\Resources;
use Carbon\CarbonImmutable as Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Calendar
{
    public const MODULE_BY_SOURCE = [
        'events' => 'calendar', 'tasks' => 'tasks', 'exams' => 'education', 'assignments' => 'education',
        'projects' => 'projects', 'milestones' => 'projects', 'goal-milestones' => 'goals', 'study-sessions' => 'education',
        'classes' => 'education', 'habits' => 'habits', 'subscriptions' => 'finance',
    ];

    public function __construct(private Records $records) {}

    public function enabledSources(User $user): array
    {
        $modules = $user->preference?->modules ?? Resources::MODULES;

        return array_keys(array_filter(self::MODULE_BY_SOURCE, fn ($module) => in_array($module, $modules, true)));
    }

    public function events(User $user, Date $from, Date $to, ?array $sources = null, ?string $search = null): array
    {
        $sources ??= array_keys(self::MODULE_BY_SOURCE);
        $zone = $from->timezone;
        $first = $from->toDateString();
        $last = $to->toDateString();
        $events = [];
        if (in_array('events', $sources, true)) {
            $categories = DB::table('categories')->where('user_id', $user->id)->where('module', 'calendar')->pluck('color', 'id');
            foreach ($this->records->query('events', $user->id)->where('starts_at', '<=', $to->utc())
                ->where(fn ($query) => $query->whereNotNull('recurrence')->orWhereRaw('coalesce(ends_at, starts_at) >= ?', [$from->utc()]))->get() as $row) {
                $base = Date::parse($row->starts_at, 'UTC')->setTimezone($row->timezone);
                $end = $row->ends_at ? Date::parse($row->ends_at, 'UTC') : $base;
                $length = (int) $base->diffInSeconds($end);
                foreach (Recurrence::between($base, $row->recurrence, $from->subSeconds($length), $to) as $start) {
                    $key = $start->utc()->format('YmdHis');
                    $events[] = $this->item('events', $row, $start, $row->all_day, $start->addSeconds($length), $key, $categories[$row->category_id] ?? null)
                        + ['can_reschedule' => $row->recurrence === null];
                }
            }
        }
        foreach (array_intersect(['tasks', 'exams', 'assignments', 'projects', 'milestones', 'goal-milestones', 'study-sessions'], $sources) as $resource) {
            $query = $this->records->query($resource, $user->id)->whereBetween('due_on', [$first, $last]);
            if ($resource === 'tasks') {
                $query->whereNull('archived_at')->where('status', '!=', 'cancelled');
            }
            if ($resource === 'projects') {
                $query->whereIn('status', ['planned', 'active']);
            }
            foreach ($query->get() as $row) {
                $event = $this->item($resource, $row, Date::parse($row->due_on.' '.($row->due_time ?? '00:00'), $zone), ! $row->due_time);
                if ($resource === 'tasks' && $row->series_id) {
                    $event['uid'] = $this->taskOccurrenceUid($row->series_id, $row->occurrence_on);
                }
                $events[] = $event;
            }
        }
        if (in_array('tasks', $sources, true) && $to >= Date::today($zone)) {
            array_push($events, ...$this->projectedTasks($user, max($from, Date::today($zone)), $to));
        }
        foreach (array_intersect(['classes', 'habits', 'subscriptions'], $sources) as $resource) {
            $query = $this->records->query($resource, $user->id);
            if ($resource === 'habits') {
                $query->where('status', 'active')->where('start_on', '<=', $to->toDateString());
            }
            if ($resource === 'subscriptions') {
                $query->where('active', true)->where('due_on', '<=', $to->toDateString());
            }
            $records = $query->get();
            $terms = $resource === 'classes' ? DB::table('courses AS course')
                ->join('semesters AS semester', 'semester.id', '=', 'course.semester_id')
                ->where('course.user_id', $user->id)->whereIn('course.id', $records->pluck('course_id'))
                ->get(['course.id', 'semester.start_on', 'semester.due_on'])->keyBy('id') : null;
            $completions = $resource === 'habits' ? DB::table('habit_completions')->where('user_id', $user->id)
                ->whereBetween('occurrence_on', [$first, $last])->whereIn('habit_id', $records->pluck('id'))
                ->get(['habit_id', 'occurrence_on', 'met_target'])->groupBy('habit_id')->map->pluck('met_target', 'occurrence_on') : null;
            foreach ($this->records->relatedMany($records) as $row) {
                if ($resource === 'subscriptions') {
                    foreach (Recurrence::between(Date::parse($row->due_on, $zone), $row->recurrence, $from, $to) as $day) {
                        $events[] = $this->item($resource, $row, $day, true, key: $day->toDateString());
                    }
                    continue;
                }
                if ($resource === 'habits') {
                    $start = Date::parse($row->start_on, $zone);
                }
                $term = $terms?->get($row->course_id);
                $startDay = $term ? max($from, Date::parse($term->start_on, $zone)) : $from;
                $endDay = $term ? min($to, Date::parse($term->due_on, $zone)->endOfDay()) : $to;
                for ($day = $startDay; $day <= $endDay; $day = $day->addDay()) {
                    $scheduled = $resource === 'classes'
                        ? $day->dayOfWeekIso === (int) $row->weekday
                        : Recurrence::habit($day, $start, $row->frequency, $row->weekdays);
                    if ($scheduled) {
                        $date = $day->toDateString();
                        $time = $resource === 'classes' ? $row->starts_time : $row->remind_time;
                        $end = $resource === 'classes' ? Date::parse("$date {$row->ends_time}", $zone) : null;
                        $event = $this->item($resource, $row, Date::parse($date.' '.($time ?? '00:00'), $zone), ! $time, $end, $date);
                        if ($resource === 'habits') {
                            $event['completed'] = $completions->get($row->id)?->get($date) ?? false;
                        } else {
                            $event += ['course_title' => $row->course_title, 'location' => $row->location];
                        }
                        $events[] = $event;
                    }
                }
            }
        }
        if ($search !== null && $search !== '') {
            $events = array_values(array_filter($events, fn ($event) => mb_stripos($event['title'], $search) !== false));
        }
        usort($events, fn ($a, $b) => [$a['starts_at'], $a['uid']] <=> [$b['starts_at'], $b['uid']]);

        return $events;
    }

    public function conflicts(array $items): array
    {
        $latestEnding = null;
        $conflicts = [];
        foreach ($items as $index => $item) {
            if ($item['all_day'] || $item['completed'] || ! $item['ends_at'] || $item['ends_at'] <= $item['starts_at']) {
                continue;
            }
            if ($latestEnding !== null && $items[$latestEnding]['ends_at'] > $item['starts_at']) {
                $conflicts[$latestEnding] = $conflicts[$index] = true;
            }
            if ($latestEnding === null || $item['ends_at'] > $items[$latestEnding]['ends_at']) {
                $latestEnding = $index;
            }
        }
        foreach ($conflicts as $index => $value) {
            $items[$index]['conflict'] = $value;
        }

        return $items;
    }

    public function reschedule(User $user, int $id, array $input): void
    {
        DB::transaction(function () use ($user, $id, $input) {
            DB::table('users')->where('id', $user->id)->lockForUpdate()->first();
            $event = $this->records->query('events', $user->id)->lockForUpdate()->findOrFail($id);
            if ($event->recurrence !== null) {
                throw ValidationException::withMessages(['date' => __('Edit recurring events from their record editor.')]);
            }
            if ($event->all_day && isset($input['minutes'])) {
                throw ValidationException::withMessages(['minutes' => __('All-day events do not have a timed duration.')]);
            }
            $zone = $event->all_day ? $event->timezone : ($user->preference?->timezone ?? 'UTC');
            $oldStart = Date::parse($event->starts_at, 'UTC')->setTimezone($zone);
            $oldEnd = $event->ends_at ? Date::parse($event->ends_at, 'UTC')->setTimezone($zone) : null;
            $start = $oldStart;
            if (isset($input['date'])) {
                $wallTime = $input['date'].' '.$oldStart->format('H:i:s');
                $start = Date::parse($wallTime, $zone);
                if ($start->format('Y-m-d H:i:s') !== $wallTime) {
                    throw ValidationException::withMessages(['date' => __('That clock time is unavailable on the selected date.')]);
                }
            }
            $end = match (true) {
                isset($input['minutes']) => $start->utc()->addMinutes($input['minutes']),
                $oldEnd === null => null,
                (bool) $event->all_day => $start->addDays((int) $oldStart->startOfDay()->diffInDays($oldEnd->startOfDay())),
                default => $start->utc()->addSeconds((int) $oldStart->diffInSeconds($oldEnd)),
            };
            $this->records->save('events', $user->id, [
                'starts_at' => $start->utc()->toIso8601String(),
                'ends_at' => $end?->utc()->toIso8601String(),
            ], $id);
        });
    }

    private function projectedTasks(User $user, Date $from, Date $to): array
    {
        $range = [$from->toDateString(), $to->toDateString()];
        $seen = DB::table('recurrence_occurrences')->where('user_id', $user->id)->where('source', 'tasks')->whereBetween('occurrence_on', $range)
            ->get(['source_id', 'occurrence_on'])->groupBy('source_id')->map->pluck('occurrence_on', 'occurrence_on');
        $copies = $this->records->query('tasks', $user->id)->whereNotNull('series_id')->whereBetween('occurrence_on', $range)
            ->get(['series_id', 'occurrence_on'])->groupBy('series_id')->map->pluck('occurrence_on', 'occurrence_on');
        $series = $this->records->query('tasks', $user->id)->whereNull('series_id')->whereNull('archived_at')->where('status', '!=', 'cancelled')
            ->whereNotNull('recurrence')->where('due_on', '<=', $range[1])->get();
        $events = [];
        foreach ($series as $row) {
            $anchor = Date::parse($row->due_on.' '.($row->due_time ?? '00:00'), $from->timezone);
            foreach (Recurrence::between($anchor, $row->recurrence, $from, $to) as $date) {
                $day = $date->toDateString();
                if ($day === $row->due_on || isset($seen[$row->id][$day]) || isset($copies[$row->id][$day])) {
                    continue;
                }
                $event = $this->item('tasks', $row, $date, ! $row->due_time);
                $event['uid'] = $this->taskOccurrenceUid($row->id, $day);
                $event['projected'] = true;
                $event['completed'] = false;
                $events[] = $event;
            }
        }

        return $events;
    }

    private function taskOccurrenceUid(int $seriesId, string $day): string
    {
        return "tasks-$seriesId-$day@lifeos";
    }

    private function item(string $resource, object $row, Date $start, bool $allDay, ?Date $end = null, ?string $key = null, ?string $color = null): array
    {
        return [
            'uid' => $resource.'-'.$row->id.($key ? '-'.$key : '').'@lifeos',
            'id' => $row->id, 'source' => $resource, 'title' => $row->title, 'color' => $color,
            'starts_at' => $start->utc()->toIso8601String(), 'ends_at' => $end?->utc()->toIso8601String(),
            'local_date' => $start->toDateString(), 'local_end' => $end?->toDateString(), 'all_day' => $allDay,
            'completed' => (bool) ($row->completed ?? false) || ($resource === 'tasks' && $row->status === 'completed'),
            'remind_minutes' => $row->remind_minutes ?? ($resource === 'habits' && $row->remind_time ? 0 : null),
        ];
    }

    public function ics(array $events): string
    {
        $escape = fn (string $value) => str_replace(["\\", "\r\n", "\r", "\n", ',', ';'], ["\\\\", "\\n", "\\n", "\\n", "\\,", "\\;"], $value);
        $stamp = fn ($value) => Date::parse($value)->utc()->format('Ymd\THis\Z');
        $rows = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//LifeOS//Calendar//EN', 'CALSCALE:GREGORIAN'];
        foreach ($events as $event) {
            array_push($rows, 'BEGIN:VEVENT', 'UID:'.$event['uid'], 'DTSTAMP:'.$stamp(now()), 'SUMMARY:'.$escape($event['title']));
            if ($event['all_day']) {
                $rows[] = 'DTSTART;VALUE=DATE:'.str_replace('-', '', $event['local_date']);
                $last = $event['local_end'] ?? $event['local_date'];
                $rows[] = 'DTEND;VALUE=DATE:'.Date::parse($last)->addDay()->format('Ymd');
            } else {
                $rows[] = 'DTSTART:'.$stamp($event['starts_at']);
                if ($event['ends_at'] && $event['ends_at'] !== $event['starts_at']) {
                    $rows[] = 'DTEND:'.$stamp($event['ends_at']);
                }
            }
            $rows[] = 'END:VEVENT';
        }
        $rows[] = 'END:VCALENDAR';

        return implode("\r\n", array_map(function ($row) {
            $lines = [];
            $limit = 75;
            while (strlen($row) > $limit) {
                $chunk = mb_strcut($row, 0, $limit, 'UTF-8');
                $lines[] = $chunk;
                $row = substr($row, strlen($chunk));
                $limit = 74;
            }
            $lines[] = $row;

            return implode("\r\n ", $lines);
        }, $rows))."\r\n";
    }
}
