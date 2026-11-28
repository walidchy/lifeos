<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AnalyticsTest extends TestCase
{
    use RefreshDatabase;

    public function test_history_survives_record_edits_and_exports_match_the_period(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-10-02T12:00:00Z'));
        Sanctum::actingAs(User::factory()->create());
        $save = fn ($path, $body) => $this->postJson('/api/v1/'.$path, $body)->assertCreated()->json('data.id');
        $task = $save('tasks', ['title' => 'Revision', 'due_on' => '2026-10-02']);
        $this->postJson('/api/v1/tasks/bulk', ['ids' => [$task], 'action' => 'complete'])->assertNoContent();
        $goal = $save('goals', ['title' => 'Finish books', 'status' => 'completed']);
        $habit = ['title' => 'Reading', 'start_on' => '2026-10-01', 'kind' => 'numeric', 'frequency' => 'daily', 'target' => 8];
        $habitId = $save('habits', $habit);
        $this->putJson('/api/v1/habits/'.$habitId.'/completion', ['date' => '2026-10-02', 'value' => 8])->assertOk()->assertJsonPath('data.today_done', true);
        $category = $save('categories', ['name' => 'Books', 'module' => 'finance']);
        $account = $save('accounts', ['title' => 'Book account', 'kind' => 'cash', 'currency' => 'EUR']);
        $save('budgets', ['category_id' => $category, 'currency' => 'EUR', 'month_on' => '2026-10-01', 'amount_minor' => 1000]);
        $save('transactions', ['title' => 'Paperback', 'kind' => 'expense', 'amount_minor' => 199, 'account_id' => $account, 'category_id' => $category, 'occurred_on' => '2026-10-02']);

        $this->travelTo(CarbonImmutable::parse('2026-11-02T12:00:00Z'));
        $this->postJson('/api/v1/tasks/bulk', ['ids' => [$task], 'action' => 'move', 'status' => 'todo'])->assertNoContent();
        $this->postJson('/api/v1/tasks/bulk', ['ids' => [$task], 'action' => 'archive'])->assertNoContent();
        $this->putJson('/api/v1/goals/'.$goal, ['title' => 'Renamed goal', 'status' => 'archived'])->assertOk();
        $this->putJson('/api/v1/habits/'.$habitId, array_replace($habit, ['status' => 'paused', 'target' => 12, 'frequency' => 'weekly']))->assertOk();

        $query = '?period=month&date=2026-10-15';
        $report = $this->getJson('/api/v1/analytics'.$query)->assertOk()->assertJsonPath('data.tasks_due', 1)->assertJsonPath('data.tasks_done', 1)
            ->assertJsonPath('data.goals_completed', 1)->assertJsonPath('data.habits_done', 1)->assertJsonPath('data.habits_scheduled', 31)
            ->assertJsonPath('data.series.0.tasks', 1)->assertJsonPath('data.series.0.finance.EUR.expense', 199)->assertJsonPath('data.budgets.0.spent_minor', 199)->json('data');
        $response = $this->get('/api/v1/analytics/csv'.$query)->assertOk()->assertDownload('lifeos-analytics.csv');
        $csv = array_map(fn ($line) => str_getcsv($line, escape: ''), explode("\n", trim($response->streamedContent())));
        $header = array_shift($csv);
        $rows = array_map(fn ($line) => array_combine($header, $line), $csv);
        $this->assertSame((string) $report['habits_done'], $rows[0]['habits_done']);
        $this->assertSame((string) $report['goals_completed'], $rows[0]['goals_completed']);
        $this->assertSame('199', collect($rows)->firstWhere('section', 'budget')['budget_spent_minor']);
        $budgetCsv = $this->get('/api/v1/analytics/csv'.$query.'&section=budgets')->assertOk()->streamedContent();
        $this->assertStringContainsString('budget,2026-10-01', $budgetCsv);
        $this->assertStringNotContainsString('summary,', $budgetCsv);
        $this->assertStringNotContainsString('finance,', $budgetCsv);
    }
}
