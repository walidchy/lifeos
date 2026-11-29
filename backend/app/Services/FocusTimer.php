<?php

namespace App\Services;

use App\Models\User;
use Carbon\CarbonImmutable as Date;
use Carbon\CarbonInterface;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

class FocusTimer
{
    public function focusSecondsToday(User $user, Date $day): int
    {
        $bounds = [$day->startOfDay()->utc(), Date::now('UTC')];

        return (int) $this->sessions($user)->where('kind', 'focus')->where(function (Builder $query) use ($bounds) {
            $query->where(fn (Builder $completed) => $completed->where('state', 'completed')->whereBetween('finished_at', $bounds))
                ->orWhere(fn (Builder $elapsed) => $elapsed->where('state', 'running')->whereBetween('ends_at', $bounds));
        })->sum('duration_seconds');
    }

    public function summary(User $user): array
    {
        $now = Date::now('UTC')->setMicrosecond(0);
        $active = $this->withReferences($user)->where(function (Builder $query) use ($now) {
            $query->where('state', 'paused')
                ->orWhere(fn (Builder $running) => $running->where('state', 'running')->where('ends_at', '>', $now));
        })->first();
        $history = $this->withReferences($user)->where(function (Builder $query) use ($now) {
            $query->whereIn('state', ['completed', 'cancelled'])
                ->orWhere(fn (Builder $elapsed) => $elapsed->where('state', 'running')->where('ends_at', '<=', $now));
        })->latest('focus_sessions.id')->paginate(10)->through(function (object $session) {
            if ($session->state === 'running') {
                $session->state = 'completed';
                $session->finished_at = $session->ends_at;
                $session->ends_at = null;
            }

            return $this->present($session);
        });

        $local = $now->setTimezone($user->preference?->timezone ?? 'UTC');
        $week = $local->startOfWeek(CarbonInterface::MONDAY)->utc();
        $day = $local->startOfDay()->utc();
        $totals = $this->sessions($user)->whereIn('state', ['completed', 'running'])->where('kind', 'focus')
            ->whereRaw('COALESCE(finished_at, ends_at) BETWEEN ? AND ?', [$week, $now])
            ->selectRaw('SUM(duration_seconds) AS focus_week, SUM(duration_seconds) FILTER (WHERE COALESCE(finished_at, ends_at) >= ?) AS focus_today, '
                .'SUM(duration_seconds) FILTER (WHERE study) AS study_week, SUM(duration_seconds) FILTER (WHERE study AND COALESCE(finished_at, ends_at) >= ?) AS study_today', [$day, $day])->first();

        return [
            'server_time' => $now->toIso8601String(),
            'active' => $active ? $this->present($active) : null,
            'history' => $history,
            'totals' => array_map(fn ($seconds) => (int) $seconds, (array) $totals),
        ];
    }

    public function start(User $user, array $input): array
    {
        return DB::transaction(function () use ($user, $input) {
            $this->lockOwner($user);
            $now = Date::now('UTC')->setMicrosecond(0);
            $this->completeElapsed($user, $now);
            abort_if($this->sessions($user)->whereIn('state', ['running', 'paused'])->exists(), 409, __('A timer is already active.'));
            $seconds = $input['minutes'] * 60;
            $id = $this->sessions($user)->insertGetId([
                'user_id' => $user->id,
                'kind' => $input['kind'], 'state' => 'running', 'duration_seconds' => $seconds,
                'study' => (bool) ($input['study'] ?? isset($input['course_id'])),
                'task_id' => $input['task_id'] ?? null, 'course_id' => $input['course_id'] ?? null,
                'ends_at' => $now->addSeconds($seconds), 'created_at' => $now, 'updated_at' => $now,
            ]);

            return $this->present($this->withReferences($user)->where('focus_sessions.id', $id)->first());
        });
    }

    public function change(User $user, int $id, string $action): array
    {
        return DB::transaction(function () use ($user, $id, $action) {
            $this->lockOwner($user);
            $now = Date::now('UTC')->setMicrosecond(0);
            $this->completeElapsed($user, $now);
            $query = $this->sessions($user)->where('id', $id);
            $session = $query->lockForUpdate()->first();
            abort_unless($session, 404);
            $changes = match (true) {
                $action === 'pause' && $session->state === 'running' => [
                    'state' => 'paused', 'ends_at' => null,
                    'remaining_seconds' => Date::parse($session->ends_at)->getTimestamp() - $now->getTimestamp(),
                ],
                $action === 'resume' && $session->state === 'paused' => [
                    'state' => 'running', 'ends_at' => $now->addSeconds($session->remaining_seconds), 'remaining_seconds' => null,
                ],
                $action === 'cancel' && in_array($session->state, ['running', 'paused'], true) => [
                    'state' => 'cancelled', 'finished_at' => $now, 'ends_at' => null, 'remaining_seconds' => null,
                ],
                default => [],
            };
            if ($changes) {
                $query->update($changes + ['updated_at' => $now]);
            }

            return $this->present($this->withReferences($user)->where('focus_sessions.id', $id)->first());
        });
    }

    private function completeElapsed(User $user, Date $now): void
    {
        $this->settle($this->sessions($user), $now);
    }

    public function settleDue(): void
    {
        $this->settle(DB::table('focus_sessions'), Date::now('UTC')->setMicrosecond(0));
    }

    private function settle(Builder $sessions, Date $now): void
    {
        $sessions->where('state', 'running')->where('ends_at', '<=', $now)->update([
            'state' => 'completed', 'finished_at' => DB::raw('ends_at'), 'ends_at' => null, 'updated_at' => $now,
        ]);
    }

    private function lockOwner(User $user): void
    {
        abort_unless(DB::table('users')->where('id', $user->id)->lockForUpdate()->first(['id']), 401);
    }

    private function sessions(User $user): Builder
    {
        return DB::table('focus_sessions')->where('focus_sessions.user_id', $user->id);
    }

    private function withReferences(User $user): Builder
    {
        return $this->sessions($user)
            ->leftJoin('tasks', 'tasks.id', '=', 'focus_sessions.task_id')
            ->leftJoin('courses', 'courses.id', '=', 'focus_sessions.course_id')
            ->select('focus_sessions.*', 'tasks.title as task_title', 'courses.title as course_title');
    }

    private function present(object $session): array
    {
        $data = (array) $session;
        unset($data['user_id']);
        foreach (['ends_at', 'finished_at', 'created_at', 'updated_at'] as $key) {
            $data[$key] = $data[$key] ? Date::parse($data[$key])->utc()->toIso8601String() : null;
        }

        return $data;
    }
}
