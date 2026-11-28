<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\DispatchScheduledWork;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SchedulerTest extends TestCase
{
    use RefreshDatabase;

    public function test_retries_generate_each_occurrence_and_reminder_once(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-04-03T12:00:00Z'));
        $user = User::factory()->create();
        $user->preference()->create(['modules' => ['tasks', 'finance'], 'reminders_enabled' => true]);
        Sanctum::actingAs($user);
        $task = $this->postJson('/api/v1/tasks', [
            'title' => 'Feed plants', 'due_on' => '2026-04-02', 'due_time' => '12:00', 'recurrence' => 'daily', 'remind_minutes' => 0,
        ])->assertCreated()->json('data.id');
        $account = $this->postJson('/api/v1/accounts', ['title' => 'Cash', 'kind' => 'cash', 'currency' => 'MAD'])->assertCreated()->json('data.id');
        $this->postJson('/api/v1/subscriptions', [
            'title' => 'Membership', 'account_id' => $account, 'recurrence' => 'monthly', 'due_on' => '2026-04-03', 'amount_minor' => 1250,
        ])->assertCreated();

        $scheduler = app(DispatchScheduledWork::class);
        $scheduler->run();
        $scheduler->run();
        $this->assertDatabaseCount('tasks', 2);
        $this->assertDatabaseCount('financial_transactions', 1);
        $this->assertDatabaseCount('notifications', 3);
        $copy = DB::table('tasks')->where('series_id', $task)->first();
        $this->assertSame('2026-04-03', $copy->due_on);
        $this->deleteJson('/api/v1/tasks/'.$copy->id)->assertNoContent();
        $scheduler->run();
        $this->assertDatabaseCount('tasks', 1);
        $this->assertDatabaseCount('financial_transactions', 1);
        $this->assertDatabaseCount('notifications', 3);
        $notice = $this->getJson('/api/v1/notifications')->assertOk()->json('data.0.id');
        $this->putJson('/api/v1/notifications/'.$notice.'/read')->assertNoContent();
        $this->assertNotNull($user->notifications()->findOrFail($notice)->read_at);
    }

    public function test_a_projected_task_keeps_its_calendar_identity_and_reminds_once_when_materialized(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-05-01T12:00:00Z'));
        $user = User::factory()->create();
        $user->preference()->create(['modules' => ['tasks'], 'reminders_enabled' => true]);
        Sanctum::actingAs($user);
        $series = $this->postJson('/api/v1/tasks', ['title' => 'Weekly plan', 'due_on' => '2026-04-25', 'due_time' => '12:00', 'status' => 'completed', 'recurrence' => 'weekly', 'remind_minutes' => 1440])->assertCreated()->json('data.id');
        $path = '/api/v1/calendar?from=2026-05-02&to=2026-05-02';
        $projected = $this->getJson($path)->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.projected', true)->json('data.0');
        $this->assertSame($series, $projected['id']);
        $scheduler = app(DispatchScheduledWork::class);
        $this->assertSame(0, $scheduler->run());
        $this->assertDatabaseCount('notifications', 1);
        $this->travelTo(CarbonImmutable::parse('2026-05-02T12:00:00Z'));
        $this->assertSame(0, $scheduler->run());
        $copy = $this->getJson($path)->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.uid', $projected['uid'])->json('data.0.id');
        $this->assertNotSame($series, $copy);
        $this->assertDatabaseCount('notifications', 1);
        $this->deleteJson('/api/v1/tasks/'.$copy)->assertNoContent();
        $this->getJson($path)->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_completed_habits_are_skipped_but_partial_habits_can_remind(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-05-01T12:00:00Z'));
        $user = User::factory()->create();
        $user->preference()->create(['modules' => ['habits'], 'reminders_enabled' => true]);
        Sanctum::actingAs($user);
        foreach (['Completed reading' => 8, 'Partial reading' => 3] as $title => $value) {
            $id = $this->postJson('/api/v1/habits', ['title' => $title, 'start_on' => '2026-05-01', 'frequency' => 'daily', 'kind' => 'numeric', 'target' => 8, 'remind_time' => '10:00'])->assertCreated()->json('data.id');
            $this->putJson('/api/v1/habits/'.$id.'/completion', ['date' => '2026-05-01', 'value' => $value])->assertOk();
        }
        $scheduler = app(DispatchScheduledWork::class);
        $this->assertSame(0, $scheduler->run());
        $this->assertSame(0, $scheduler->run());
        $this->getJson('/api/v1/notifications')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.data.title', 'Partial reading');
    }
}
