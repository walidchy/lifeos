<?php

namespace App\Services;

use App\Models\PersonalRecord;
use App\Models\User;
use Carbon\CarbonImmutable as Date;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class Habits
{
    public function __construct(private Records $records) {}

    public function completion(User $user, int $id, string $day, ?float $value): array
    {
        return DB::transaction(function () use ($user, $id, $day, $value) {
            DB::table('users')->where('id', $user->id)->lockForUpdate()->first();
            $habit = $this->records->query('habits', $user->id)->findOrFail($id);
            $zone = $user->preference?->timezone ?? 'UTC';
            $date = Date::parse($day, $zone);
            $version = $this->versions($user->id, [$id])->get($id, collect())->last(fn ($row) => $row->effective_on <= $day);
            $existing = DB::table('habit_completions')->where(['user_id' => $user->id, 'habit_id' => $id, 'occurrence_on' => $day]);
            $scheduled = $version && $version->active && $this->onSchedule($date, $version);
            if ($date > Date::today($zone) || (! $scheduled && ! ($value === null && $existing->exists()))) {
                throw ValidationException::withMessages(['date' => __('Choose a past or current scheduled day for an active habit.')]);
            }
            if ($value === null) {
                $existing->delete();
            } else {
                $logged = $habit->kind === 'boolean' ? 1 : round($value, 2);
                DB::table('habit_completions')->upsert([[
                    'user_id' => $user->id, 'habit_id' => $id, 'occurrence_on' => $day, 'value' => $logged,
                    'met_target' => $logged >= $version->target, 'created_at' => now(), 'updated_at' => now(),
                ]], ['habit_id', 'occurrence_on'], ['value', 'met_target', 'updated_at']);
            }

            return $this->summaries($user, collect([$habit]))->sole();
        });
    }

    public function summaries(User $user, Collection $habits): Collection
    {
        if ($habits->isEmpty()) {
            return $habits;
        }
        $ids = $habits->pluck('id')->all();
        $today = Date::today($user->preference?->timezone ?? 'UTC');
        $versions = $this->versions($user->id, $ids);
        $logged = $this->logs($user->id, $ids, $today);
        $this->records->relatedMany($habits);

        return $habits->map(fn ($habit) => $this->summary($today, $habit, $versions->get($habit->id, collect()), $logged->get($habit->id, collect())));
    }

    public function reportDays(User $user, Date $from, Date $until): array
    {
        if ($from > $until) {
            return [];
        }
        $ids = $this->records->query('habits', $user->id)->pluck('id')->all();
        $logs = $this->logs($user->id, $ids, $until, $from);
        $counts = [];
        foreach ($this->versions($user->id, $ids) as $id => $versions) {
            $logged = $logs->get($id, collect());
            $scheduled = $this->scheduled($versions, $from, $until);
            foreach ($scheduled + array_fill_keys($logged->keys()->all(), true) as $day => $_) {
                $counts[$day]['scheduled'] = ($counts[$day]['scheduled'] ?? 0) + 1;
                $counts[$day]['done'] = ($counts[$day]['done'] ?? 0) + (int) ($logged->get($day)?->met_target ?? false);
            }
        }

        return $counts;
    }

    private function summary(Date $today, PersonalRecord $habit, Collection $versions, Collection $logs): array
    {
        $day = $today->toDateString();
        $window = $today->subDays(89);
        $scheduled = $this->scheduled($versions, $window, $today);
        $completed = $logs->where('met_target', true);
        $week = $month = ['done' => 0, 'scheduled' => 0];
        foreach ($scheduled + array_fill_keys($logs->keys()->all(), true) as $date => $_) {
            $hit = (int) $completed->has($date);
            if ($date >= $today->startOfWeek()->toDateString()) {
                $week['scheduled']++;
                $week['done'] += $hit;
            }
            if ($date >= $today->startOfMonth()->toDateString()) {
                $month['scheduled']++;
                $month['done'] += $hit;
            }
        }

        $previous = null;
        $run = $best = 0;
        foreach ($completed->keys() as $date) {
            $expected = $this->previous(Date::parse($date, $today->timezone), $versions);
            $run = $previous !== null && ($expected === null || $previous >= $expected) ? $run + 1 : 1;
            $best = max($best, $run);
            $previous = $date;
        }
        $lastExpected = $this->previous($today, $versions);

        return $habit->toArray() + [
            'date' => $day, 'scheduled_today' => isset($scheduled[$day]), 'today_value' => $logs->get($day)?->value,
            'today_done' => $completed->has($day),
            'current_streak' => $previous !== null && ($lastExpected === null || $previous >= $lastExpected) ? $run : 0,
            'best_streak' => $best, 'week' => $week, 'month' => $month,
            'heatmap' => $logs->filter(fn ($log, $date) => $date >= $window->toDateString())->map->value->all(),
            'completed_dates' => $completed->keys()->filter(fn ($date) => $date >= $window->toDateString())->values()->all(),
            'editable_dates' => array_keys($scheduled),
        ];
    }

    private function versions(int $userId, array $ids): Collection
    {
        return PersonalRecord::owned('habit_schedule_versions', $userId)->whereIn('habit_id', $ids)->orderBy('effective_on')->get()->groupBy('habit_id');
    }

    private function logs(int $userId, array $ids, Date $until, ?Date $from = null): Collection
    {
        return DB::table('habit_completions')->where('user_id', $userId)->whereIn('habit_id', $ids)
            ->where('occurrence_on', '<=', $until->toDateString())
            ->when($from, fn ($query) => $query->where('occurrence_on', '>=', $from->toDateString()))
            ->orderBy('occurrence_on')->get(['habit_id', 'occurrence_on', 'value', 'met_target'])->groupBy('habit_id')->map->keyBy('occurrence_on');
    }

    private function scheduled(Collection $versions, Date $from, Date $until): array
    {
        $days = [];
        foreach ($versions as $index => $version) {
            if (! $version->active) {
                continue;
            }
            $next = $versions->get($index + 1);
            $minimum = Date::parse(max($version->effective_on, $version->start_on), $from->timezone);
            $end = $next ? min($until, Date::parse($next->effective_on, $from->timezone)->subDay()) : $until;
            for ($day = max($from, $minimum); $day <= $end; $day = $day->addDay()) {
                if ($this->onSchedule($day, $version)) {
                    $days[$day->toDateString()] = true;
                }
            }
        }

        return $days;
    }

    private function previous(Date $before, Collection $versions): ?string
    {
        $end = $before->subDay();
        foreach ($versions->reverse() as $version) {
            $effective = Date::parse($version->effective_on, $before->timezone);
            if ($version->active && $end >= $effective) {
                $start = max($effective, Date::parse($version->start_on, $before->timezone));
                for ($day = $end, $i = 0; $i < 7 && $day >= $start; $day = $day->subDay(), $i++) {
                    if ($this->onSchedule($day, $version)) {
                        return $day->toDateString();
                    }
                }
            }
            $end = min($end, $effective->subDay());
        }

        return null;
    }

    private function onSchedule(Date $day, PersonalRecord $version): bool
    {
        return Recurrence::habit($day, Date::parse($version->start_on, $day->timezone), $version->frequency, $version->weekdays ?? []);
    }
}
