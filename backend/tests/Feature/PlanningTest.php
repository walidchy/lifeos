<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable as Date;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PlanningTest extends TestCase
{
    use RefreshDatabase;

    public function test_study_objectives_link_owned_course_activity_to_the_local_week_and_are_exportable(): void
    {
        $this->travelTo(Date::parse('2026-03-30T03:30:00Z'));
        $owner = User::factory()->create();
        $owner->preference()->create(['timezone' => 'America/New_York']);
        Sanctum::actingAs($owner);
        $path = '/api/v1/planning/study-objectives';
        $course = $this->postJson('/api/v1/courses', ['title' => 'Chemistry'])->assertCreated()->json('data.id');
        $this->putJson($path, ['course_id' => $course, 'target_minutes' => 10081])->assertUnprocessable();
        $this->putJson($path, ['course_id' => $course, 'target_minutes' => 120])->assertNoContent();
        $this->putJson($path.'?date=2026-03-25', ['course_id' => $course, 'target_minutes' => 90])->assertNoContent();
        foreach ([['2026-03-29', 35, true], ['2026-03-29', 55, false], ['2026-03-30', 20, true]] as [$date, $minutes, $completed]) {
            $this->postJson('/api/v1/study-sessions', ['title' => 'Kinetics', 'course_id' => $course, 'due_on' => $date,
                'minutes' => $minutes, 'completed' => $completed])->assertCreated();
        }
        $this->postJson('/api/v1/focus/sessions', ['kind' => 'focus', 'minutes' => 10, 'course_id' => $course])->assertCreated();
        $this->travelTo(Date::parse('2026-03-30T03:45:00Z'));
        $this->getJson($path)->assertOk()->assertJsonPath('data.from', '2026-03-23')->assertJsonPath('data.current', true)
            ->assertJsonPath('data.objectives.0.course_id', $course)->assertJsonPath('data.objectives.0.target_minutes', 90)
            ->assertJsonPath('data.objectives.0.logged_minutes', 35)->assertJsonPath('data.objectives.0.timed_minutes', 10);
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonCount(1, 'study_objectives');
        $this->travelTo(Date::parse('2026-03-30T04:00:00Z'));
        $this->getJson($path)->assertOk()->assertJsonCount(0, 'data.objectives');
        $prior = '?date=2026-03-29';
        $this->getJson($path.$prior)->assertOk()->assertJsonPath('data.current', false)->assertJsonPath('data.objectives.0.logged_minutes', 35);

        Sanctum::actingAs(User::factory()->create());
        $this->getJson($path.$prior)->assertOk()->assertJsonCount(0, 'data.objectives');
        $this->putJson($path.$prior, ['course_id' => $course, 'target_minutes' => 70])->assertUnprocessable();
        $this->deleteJson($path.'/'.$course.$prior)->assertNotFound();
        Sanctum::actingAs($owner);
        $this->deleteJson($path.'/'.$course.$prior)->assertNoContent();
        $this->putJson($path, ['course_id' => $course, 'target_minutes' => 120])->assertNoContent();
        $this->deleteJson('/api/v1/courses/'.$course)->assertNoContent();
        $this->assertDatabaseCount('study_objectives', 0);
    }

    public function test_month_and_year_reviews_have_separate_owner_scoped_reflections_and_real_totals(): void
    {
        $this->travelTo(Date::parse('2026-06-12T12:00:00Z'));
        $owner = User::factory()->create();
        Sanctum::actingAs($owner);
        $this->postJson('/api/v1/tasks', ['title' => 'Current work', 'status' => 'completed'])->assertCreated();
        $this->putJson('/api/v1/planning/month?date=2026-06-05', ['reflection' => 'June reflection'])->assertOk();
        $this->putJson('/api/v1/planning/year', ['reflection' => 'Year reflection'])->assertOk();
        $this->getJson('/api/v1/planning/month')->assertOk()->assertJsonPath('data.from', '2026-06-01')
            ->assertJsonPath('data.to', '2026-06-30')->assertJsonPath('data.entry.reflection', 'June reflection')->assertJsonPath('data.completed_count', 1);
        $this->getJson('/api/v1/planning/year')->assertOk()->assertJsonPath('data.from', '2026-01-01')
            ->assertJsonPath('data.to', '2026-12-31')->assertJsonPath('data.entry.reflection', 'Year reflection')->assertJsonPath('data.completed_count', 1);
        $this->getJson('/api/v1/planning/month?date=2026-05-02')->assertOk()->assertJsonPath('data.completed_count', 0)
            ->assertJsonPath('data.entry.reflection', null);

        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/planning/year')->assertOk()->assertJsonPath('data.entry.reflection', null)->assertJsonPath('data.completed_count', 0);
    }

    public function test_plans_are_owned_dated_validated_and_exported(): void
    {
        $this->travelTo(Date::parse('2026-12-01T02:00:00Z'));
        $this->getJson('/api/v1/planning/day')->assertUnauthorized();
        $owner = User::factory()->create();
        $owner->preference()->create(['timezone' => 'America/Toronto']);
        Sanctum::actingAs($owner);

        $this->getJson('/api/v1/planning/day')->assertOk()
            ->assertJsonPath('data.from', '2026-11-30')->assertJsonPath('data.entry.priorities', []);
        $this->getJson('/api/v1/planning/day?date=2026-12-01')->assertUnprocessable();
        $this->putJson('/api/v1/planning/day', ['priorities' => ['One', 'Two', 'Three', 'Four'], 'reflection' => null])->assertUnprocessable();
        $this->putJson('/api/v1/planning/day', ['priorities' => ['slot' => 'One'], 'reflection' => null])->assertUnprocessable();
        $this->putJson('/api/v1/planning/week', ['priorities' => ['One'], 'reflection' => null])->assertUnprocessable();
        $plan = ['priorities' => ['Finish the draft'], 'notes' => 'Private notes', 'reflection' => 'Finished on time'];
        $this->putJson('/api/v1/planning/day', $plan + ['user_id' => $owner->id + 1])->assertOk()->assertExactJson(['data' => $plan]);
        $this->getJson('/api/v1/planning/day?date=2026-11-30')->assertOk()->assertJsonPath('data.entry', $plan);
        $this->getJson('/api/v1/planning/day?date=2026-11-29')->assertOk()->assertJsonPath('data.entry.notes', null);
        $this->putJson('/api/v1/planning/week?date=2026-11-29', ['reflection' => 'Previous week'])->assertOk();
        $this->getJson('/api/v1/planning/week?date=2026-11-25')->assertOk()
            ->assertJsonPath('data.from', '2026-11-23')->assertJsonPath('data.to', '2026-11-29')->assertJsonPath('data.entry.reflection', 'Previous week');
        $this->putJson('/api/v1/planning/day', ['priorities' => [], 'reflection' => null, 'notes' => 'Updated'])->assertOk();
        $this->assertDatabaseCount('planner_entries', 2);
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonFragment(['notes' => 'Updated'])->assertJsonCount(2, 'planner_entries');

        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/planning/day?date=2026-11-30')->assertOk()->assertJsonPath('data.entry.notes', null);
        $this->getJson('/api/v1/planning/week?date=2026-11-25')->assertOk()->assertJsonPath('data.entry.reflection', null);
        $owner->delete();
        $this->assertDatabaseCount('planner_entries', 0);
    }

    public function test_planner_and_review_aggregate_owned_records_using_local_dates(): void
    {
        $this->travelTo(Date::parse('2026-10-05T15:00:00Z'));
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/v1/tasks', ['title' => 'Other account deadline', 'due_on' => '2026-10-05'])->assertCreated();
        $owner = User::factory()->create();
        $owner->preference()->create(['timezone' => 'Africa/Casablanca']);
        Sanctum::actingAs($owner);
        $save = fn ($resource, $body) => $this->postJson('/api/v1/'.$resource, $body)->assertCreated()->json('data.id');
        $save('tasks', ['title' => 'Unfinished Monday task', 'due_on' => '2026-10-05']);
        $save('tasks', ['title' => 'Cancelled deadline', 'due_on' => '2026-10-05', 'status' => 'cancelled']);
        $late = $save('tasks', ['title' => 'Finished a day late', 'due_on' => '2026-10-05']);
        $save('events', ['title' => 'Morning lecture', 'starts_at' => '2026-10-06T08:00:00Z', 'timezone' => 'Africa/Casablanca']);
        $save('tasks', ['title' => 'Friday deadline', 'due_on' => '2026-10-09']);
        $habit = $save('habits', ['title' => 'Read', 'start_on' => '2026-10-05', 'frequency' => 'daily']);
        $goal = $save('goals', ['title' => 'Reading challenge', 'target' => 20, 'progress' => 2]);
        $eur = $save('accounts', ['title' => 'Euro cash', 'kind' => 'cash', 'currency' => 'EUR']);
        $mad = $save('accounts', ['title' => 'Dirham cash', 'kind' => 'cash', 'currency' => 'MAD']);
        $category = $save('categories', ['name' => 'Cafe', 'module' => 'finance']);
        $save('budgets', ['category_id' => $category, 'currency' => 'EUR', 'month_on' => '2026-10-01', 'amount_minor' => 175]);
        $save('transactions', ['title' => 'Library cafe', 'account_id' => $eur, 'category_id' => $category, 'kind' => 'expense', 'amount_minor' => 155, 'occurred_on' => '2026-10-05']);
        $save('transactions', ['title' => 'Tutoring', 'account_id' => $mad, 'kind' => 'income', 'amount_minor' => 12000, 'occurred_on' => '2026-10-05']);
        $course = $save('courses', ['title' => 'Literature']);
        $save('study-sessions', ['title' => 'Review slides', 'course_id' => $course, 'due_on' => '2026-10-05', 'minutes' => 55, 'completed' => true]);
        $this->postJson('/api/v1/focus/sessions', ['kind' => 'focus', 'minutes' => 25, 'study' => true])->assertCreated();

        $this->travelTo(Date::parse('2026-10-06T09:00:00Z'));
        $this->postJson('/api/v1/tasks/bulk', ['ids' => [$late], 'action' => 'complete'])->assertNoContent();
        $this->putJson('/api/v1/goals/'.$goal, ['title' => 'Reading challenge', 'target' => 20, 'progress' => 4])->assertOk();
        $this->putJson('/api/v1/habits/'.$habit.'/completion', ['date' => '2026-10-06', 'value' => 1])->assertOk();
        $save('tasks', ['title' => 'Due later today', 'due_on' => '2026-10-06']);

        $this->getJson('/api/v1/planning/day')->assertOk()->assertJsonPath('data.timeline.0.title', 'Morning lecture')
            ->assertJsonPath('data.tasks.0.title', 'Due later today')->assertJsonPath('data.habits.0.completed', true)
            ->assertJsonPath('data.deadlines.0.title', 'Friday deadline')->assertJsonCount(2, 'data.next_tasks')
            ->assertJsonPath('data.next_tasks.0.title', 'Unfinished Monday task')->assertJsonPath('data.next_tasks.1.title', 'Due later today');
        $this->getJson('/api/v1/planning/day?date=2026-10-05')->assertOk()->assertJsonCount(0, 'data.next_tasks');
        $this->getJson('/api/v1/planning/week')->assertOk()->assertJsonPath('data.from', '2026-10-05')->assertJsonPath('data.to', '2026-10-11')
            ->assertJsonPath('data.completed_count', 1)->assertJsonPath('data.completed.0.id', $late)->assertJsonPath('data.missed_count', 2)
            ->assertJsonPath('data.habits_done', 1)->assertJsonPath('data.habits_scheduled', 2)
            ->assertJsonPath('data.study_minutes', 55)->assertJsonPath('data.timed_study_minutes', 25)
            ->assertJsonPath('data.finance.EUR.expense', 155)->assertJsonPath('data.finance.MAD.income', 12000)
            ->assertJsonCount(1, 'data.goals')->assertJsonPath('data.goals.0.value', '4.00')->assertJsonCount(4, 'data.suggestions')
            ->assertJsonPath('data.suggestions.2', 'Review currencies where expenses exceeded income this week.')
            ->assertJsonPath('data.suggestions.3', 'Check monthly budgets that reached at least 80 percent of their limit.');

        $owner->preference()->update(['modules' => ['calendar']]);
        $owner->unsetRelation('preference');
        $this->getJson('/api/v1/planning/day')->assertOk()->assertJsonCount(0, 'data.tasks')->assertJsonCount(0, 'data.habits')->assertJsonCount(0, 'data.next_tasks');
        $this->getJson('/api/v1/planning/week')->assertOk()->assertJsonPath('data.missed_count', 0)->assertJsonCount(0, 'data.finance');
    }
}
