<?php

namespace App\Http\Controllers;

use App\Services\Planning;
use App\Support\Resources;
use Carbon\CarbonImmutable as Date;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class PlanningController extends Controller
{
    public function __construct(private Planning $planning) {}

    public function show(Request $request, string $period)
    {
        [$today, $start] = $this->dates($request, $period);
        $user = $request->user();
        $details = $period === 'day' ? $this->planning->day($user, $start) : $this->planning->review($user, $start, $today, $period);

        return response()->json(['data' => $details + [
            'today' => $today->toDateString(),
            'from' => $start->toDateString(),
            'to' => $start->toDateString(),
            'entry' => $this->planning->entry($user, $period, $start),
        ]])->header('Cache-Control', 'private, no-store');
    }

    public function update(Request $request, string $period)
    {
        [, $start] = $this->dates($request, $period);
        $input = $request->validate([
            'priorities' => $period === 'day' ? 'present|array|list|max:3' : 'prohibited',
            'priorities.*' => 'required|string|max:160',
            'notes' => $period === 'day' ? 'nullable|string|max:4000' : 'prohibited',
            'reflection' => 'present|nullable|string|max:6000',
        ]);

        return ['data' => $this->planning->save($request->user(), $period, $start, $input)];
    }

    public function studyObjectives(Request $request)
    {
        [$today, $start] = $this->educationWeek($request);

        return ['data' => [
            'from' => $start->toDateString(),
            'to' => $start->addDays(6)->toDateString(),
            'current' => $start->addDays(6) >= $today,
            'objectives' => $this->planning->studyObjectives($request->user(), $start, $today),
        ]];
    }

    public function saveStudyObjective(Request $request)
    {
        [, $start] = $this->educationWeek($request);
        $user = $request->user();
        $input = $request->validate([
            'course_id' => ['required', 'integer', Rule::exists('courses', 'id')->where('user_id', $user->id)],
            'target_minutes' => 'required|integer|min:1|max:10080',
        ]);
        $this->planning->saveStudyObjective($user, $start, $input['course_id'], $input['target_minutes']);

        return response()->noContent();
    }

    public function deleteStudyObjective(Request $request, int $course)
    {
        [, $start] = $this->educationWeek($request);
        abort_unless($this->planning->deleteStudyObjective($request->user(), $start, $course), 404);

        return response()->noContent();
    }

    private function educationWeek(Request $request): array
    {
        abort_unless(in_array('education', $request->user()->preference?->modules ?? Resources::MODULES, true), 403);

        return $this->dates($request, 'week');
    }

    private function dates(Request $request, string $period): array
    {
        $today = Date::today($request->user()->preference?->timezone ?? 'UTC');
        $query = $request->validate(['date' => 'sometimes|required|date_format:Y-m-d|before_or_equal:'.$today->toDateString()]);
        $start = isset($query['date']) ? Date::parse($query['date'], $today->timezone) : $today;

        return [$today, match ($period) {
            'week' => $start->startOfWeek(CarbonInterface::MONDAY),
            'month' => $start->startOfMonth(),
            'year' => $start->startOfYear(),
            default => $start,
        }];
    }
}
