<?php

namespace App\Http\Controllers;

use App\Services\Planning;
use Carbon\CarbonImmutable as Date;
use Carbon\CarbonInterface;
use Illuminate\Http\Request;

class PlanningController extends Controller
{
    public function __construct(private Planning $planning) {}

    public function show(Request $request, string $period)
    {
        [$today, $start] = $this->dates($request, $period);
        $user = $request->user();
        $details = $period === 'day' ? $this->planning->day($user, $start) : $this->planning->week($user, $start, $today);

        return response()->json(['data' => $details + [
            'today' => $today->toDateString(),
            'from' => $start->toDateString(),
            'to' => ($period === 'day' ? $start : $start->addDays(6))->toDateString(),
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

    private function dates(Request $request, string $period): array
    {
        $today = Date::today($request->user()->preference?->timezone ?? 'UTC');
        $query = $request->validate(['date' => 'sometimes|required|date_format:Y-m-d|before_or_equal:'.$today->toDateString()]);
        $start = isset($query['date']) ? Date::parse($query['date'], $today->timezone) : $today;

        return [$today, $period === 'day' ? $start : $start->startOfWeek(CarbonInterface::MONDAY)];
    }
}
