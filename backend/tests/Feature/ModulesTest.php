<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class ModulesTest extends TestCase
{
    use RefreshDatabase;

    public function test_today_uses_owned_local_day_priorities_and_finished_focus_sessions(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-02-15T00:15:00Z'));
        $other = User::factory()->create();
        Sanctum::actingAs($other);
        $this->putJson('/api/v1/planning/day', ['priorities' => ['Private plan'], 'reflection' => null])->assertOk();

        $user = User::factory()->create();
        $user->preference()->create(['timezone' => 'America/New_York']);
        Sanctum::actingAs($user);
        $this->putJson('/api/v1/planning/day?date=2026-02-13', ['priorities' => ['Previous local day'], 'reflection' => null])->assertOk();
        $this->putJson('/api/v1/planning/day', ['priorities' => ['Review the case study'], 'reflection' => null])->assertOk();
        $this->postJson('/api/v1/focus/sessions', ['kind' => 'focus', 'minutes' => 1])->assertCreated();
        $this->postJson('/api/v1/events', ['title' => 'Evening appointment', 'starts_at' => '2026-02-14T20:00:00-05:00'])->assertCreated();
        $this->postJson('/api/v1/events', ['title' => 'Tomorrow appointment', 'starts_at' => '2026-02-15T20:00:00-05:00'])->assertCreated();
        $this->postJson('/api/v1/events', ['title' => 'Ends at midnight', 'starts_at' => '2026-02-13T23:30:00-05:00', 'ends_at' => '2026-02-14T00:00:00-05:00'])->assertCreated();
        $this->travel(2)->minutes();

        $this->getJson('/api/v1/dashboard')->assertOk()->assertJsonPath('data.date', '2026-02-14')
            ->assertJsonPath('data.priorities', ['Review the case study'])->assertJsonPath('data.focus_seconds', 60)
            ->assertJsonCount(1, 'data.today_events')->assertJsonPath('data.today_events.0.title', 'Evening appointment');
    }

    public function test_sorting_filters_owned_records_before_paginating(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/v1/tags', ['name' => 'A hidden'])->assertCreated();
        Sanctum::actingAs(User::factory()->create());
        $oldest = $this->postJson('/api/v1/tags', ['name' => 'Zulu'])->assertCreated()->json('data.id');
        $alpha = $this->postJson('/api/v1/tags', ['name' => 'alpha'])->assertCreated()->json('data.id');
        $this->postJson('/api/v1/tags', ['name' => 'Bravo'])->assertCreated();

        $this->getJson('/api/v1/tags?sort=name&limit=1')->assertOk()->assertJsonPath('data.0.id', $alpha)->assertJsonPath('meta.total', 3);
        $this->getJson('/api/v1/tags?sort=name&limit=1&page=2')->assertOk()->assertJsonPath('data.0.name', 'Bravo');
        $this->getJson('/api/v1/tags?sort=oldest&limit=1')->assertOk()->assertJsonPath('data.0.id', $oldest);
        $this->getJson('/api/v1/tags?sort=q')->assertUnprocessable();
    }

    public function test_dashboard_related_queries_do_not_grow_with_multiple_habits_and_projects(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $seed = function (int $count) {
            for ($index = 0; $index < $count; $index++) {
                $this->postJson('/api/v1/projects', ['title' => 'Project '.$index])->assertCreated();
                $this->postJson('/api/v1/habits', ['title' => 'Habit '.$index, 'frequency' => 'daily', 'start_on' => now('UTC')->toDateString()])->assertCreated();
            }
        };
        $measure = function (): int {
            \Illuminate\Support\Facades\DB::enableQueryLog();
            try {
                $this->getJson('/api/v1/dashboard')->assertOk();

                return count(\Illuminate\Support\Facades\DB::getQueryLog());
            } finally {
                \Illuminate\Support\Facades\DB::disableQueryLog();
                \Illuminate\Support\Facades\DB::flushQueryLog();
            }
        };

        $seed(1);
        $baseline = $measure();
        $seed(5);
        $this->assertLessThanOrEqual($baseline, $measure());
    }

    private function createRecord(string $resource, array $fields): int
    {
        return $this->postJson('/api/v1/'.$resource, $fields)->assertCreated()->json('data.id');
    }

    public function test_dashboard_upcoming_items_follow_enabled_modules(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-28T12:00:00Z'));
        $user = User::factory()->create();
        $user->preference()->create(['modules' => ['calendar', 'education', 'projects']]);
        Sanctum::actingAs($user);
        $event = $this->createRecord('events', ['title' => 'Library visit', 'starts_at' => '2026-11-29T12:00:00Z']);
        $project = $this->createRecord('projects', ['title' => 'Portfolio']);
        $this->createRecord('milestones', ['title' => 'Portfolio draft', 'project_id' => $project, 'due_on' => '2026-11-30']);
        $course = $this->createRecord('courses', ['title' => 'Design']);
        $this->createRecord('exams', ['title' => 'Design exam', 'course_id' => $course, 'due_on' => '2026-11-30']);
        $this->getJson('/api/v1/dashboard')->assertOk()->assertJsonPath('data.event_count', 2)->assertJsonCount(1, 'data.deadlines');

        $this->putJson('/api/v1/me/preferences', ['modules' => ['calendar']])->assertOk();
        $this->getJson('/api/v1/dashboard')->assertOk()->assertJsonPath('data.event_count', 1)->assertJsonCount(1, 'data.events')
            ->assertJsonPath('data.events.0.id', $event)->assertJsonCount(0, 'data.deadlines');
    }

    public function test_project_milestone_appears_in_calendar_and_cascades_with_project(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $id = $this->createRecord('projects', ['title' => 'Portfolio']);
        $milestone = $this->createRecord('milestones', ['title' => 'Draft ready', 'project_id' => $id, 'due_on' => '2026-11-28']);
        $this->getJson('/api/v1/calendar?from=2026-11-28&to=2026-11-28')->assertJsonPath('data.0.title', 'Draft ready');
        $this->deleteJson('/api/v1/projects/'.$id)->assertNoContent();
        $this->getJson('/api/v1/milestones/'.$milestone)->assertNotFound();
    }

    public function test_course_coefficients_control_weighted_grade_and_study_minutes_are_reported(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $a = $this->createRecord('courses', ['title' => 'Algorithms', 'weight' => 3]);
        $b = $this->createRecord('courses', ['title' => 'Design', 'weight' => 1]);
        $this->createRecord('grades', ['title' => 'Midterm', 'course_id' => $a, 'score' => 15, 'maximum' => 20]);
        $this->createRecord('grades', ['title' => 'Project', 'course_id' => $b, 'score' => 90, 'maximum' => 100]);
        $this->getJson('/api/v1/grade-summary')->assertOk()->assertJsonPath('data.average', 15.75)->assertJsonPath('data.scale', 20)
            ->assertJsonPath('data.simulation_courses.0.id', $a)->assertJsonPath('data.simulation_courses.0.weight', 1)
            ->assertJsonPath('data.simulation_courses.0.points', 0.75);
        $this->createRecord('study-sessions', ['title' => 'Revision', 'course_id' => $a, 'due_on' => '2026-11-27', 'minutes' => 75]);
        $this->getJson('/api/v1/analytics?period=week&date=2026-11-27')->assertOk()->assertJsonPath('data.study_minutes', 75);
    }

    public function test_goal_history_records_real_changes_and_keeps_its_links(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $id = $this->createRecord('goals', ['title' => 'Read 10 books', 'target' => 10, 'progress' => 2]);
        $this->putJson('/api/v1/goals/'.$id, ['title' => 'Read 10 books', 'progress' => 3])->assertOk();
        $this->getJson('/api/v1/goal-progress/'.$id)->assertJsonCount(2, 'data');
        $this->createRecord('habits', ['title' => 'Read', 'goal_id' => $id, 'frequency' => 'daily', 'start_on' => '2026-11-01']);
        $this->getJson('/api/v1/habits?goal_id='.$id)->assertJsonPath('data.0.goal_id', $id);
    }

    #[DataProvider('goalHistoryTimezones')]
    public function test_goal_history_filters_in_the_owners_timezone_before_paginating(string $timezone): void
    {
        $today = CarbonImmutable::parse('2026-11-27 12:10:00', $timezone);
        $firstIncluded = CarbonImmutable::parse('2026-11-21 00:00:00', $timezone);
        $firstExcluded = CarbonImmutable::parse('2026-11-28 00:00:00', $timezone);
        $this->travelTo($today->subMinutes(10));
        $owner = User::factory()->create();
        $owner->preference()->create(['timezone' => $timezone]);
        Sanctum::actingAs($owner);
        $goal = $this->createRecord('goals', ['title' => 'Daily reading', 'progress' => 1]);
        $history = fn (string $parameters) => $this->getJson('/api/v1/goal-progress/'.$goal.$parameters);

        $this->travelTo($firstIncluded->subSecond());
        $this->putJson('/api/v1/goals/'.$goal, ['title' => 'Daily reading', 'progress' => 88])->assertOk();
        $this->travelTo($firstIncluded);
        $this->putJson('/api/v1/goals/'.$goal, ['title' => 'Daily reading', 'progress' => 89])->assertOk();
        $this->travelTo($firstExcluded);
        $this->putJson('/api/v1/goals/'.$goal, ['title' => 'Daily reading', 'progress' => 90])->assertOk();
        $this->travelTo($today);
        DB::table('goal_progress')->insert(array_map(fn (int $value) => [
            'user_id' => $owner->id, 'goal_id' => $goal, 'value' => $value,
            'created_at' => now(), 'updated_at' => now(),
        ], range(2, 31)));

        $history('?period=week')->assertOk()->assertJsonPath('total', 32)->assertJsonCount(30, 'data');
        $history('?period=week&page=2')->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.1.created_at', $firstIncluded->utc()->toIso8601String());
        $history('?period=month')->assertOk()->assertJsonPath('total', 33);
        $history('?period=invalid')->assertUnprocessable();
        Sanctum::actingAs(User::factory()->create());
        $history('?period=week')->assertNotFound();
    }

    public static function goalHistoryTimezones(): array
    {
        return [
            'Morocco' => ['Africa/Casablanca'],
            'UTC' => ['UTC'],
            'quarter-hour offset' => ['Asia/Kathmandu'],
        ];
    }

    public function test_journal_search_and_exports_are_private(): void
    {
        $owner = User::factory()->create();
        Sanctum::actingAs($owner);
        $id = $this->createRecord('journal', ['title' => 'Reflection', 'description' => 'A **quiet** day.', 'entry_on' => '2026-11-27']);
        $this->getJson('/api/v1/journal?q=quiet')->assertJsonPath('data.0.id', $id);
        $this->getJson('/api/v1/journal/export')->assertOk()->assertJsonPath('0.id', $id);
        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/journal/'.$id)->assertNotFound();
        $this->getJson('/api/v1/journal/export')->assertExactJson([]);
    }
}
