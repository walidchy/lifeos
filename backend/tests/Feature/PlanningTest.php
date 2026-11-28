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
