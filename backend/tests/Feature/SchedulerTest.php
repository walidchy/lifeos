<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\DispatchScheduledWork;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Laravel\Sanctum\Sanctum;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class SchedulerTest extends TestCase
{
    use RefreshDatabase;

    public function test_snoozing_uses_local_days_and_returns_the_same_unread_notification_at_expiry(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-03-07T17:00:00Z'));
        $owner = User::factory()->create();
        $owner->preference()->create(['timezone' => 'America/New_York', 'reminders_enabled' => true]);
        Sanctum::actingAs($owner);
        $this->postJson('/api/v1/tasks', ['title' => 'Return the book', 'due_on' => '2026-03-07', 'due_time' => '12:00', 'remind_minutes' => 0])->assertCreated();
        $scheduler = app(DispatchScheduledWork::class);
        $this->assertSame(0, $scheduler->run());
        $id = $this->getJson('/api/v1/notifications')->assertOk()->assertJsonCount(1, 'data')->json('data.0.id');
        $snooze = '/api/v1/notifications/'.$id.'/snooze';
        $this->putJson($snooze, ['duration' => 'invalid'])->assertUnprocessable();
        $this->putJson($snooze, ['duration' => 'day'])->assertNoContent();
        $this->getJson('/api/v1/notifications')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/notifications?view=snoozed')->assertOk()->assertJsonPath('data.0.snoozed_until', '2026-03-08T16:00:00.000000Z');
        $this->getJson('/api/v1/dashboard')->assertOk()->assertJsonPath('data.unread_notifications', 0);
        $this->putJson('/api/v1/notifications/read')->assertNoContent();
        $this->assertNull($owner->notifications()->findOrFail($id)->read_at);
        $this->travelTo(CarbonImmutable::parse('2026-03-08T15:59:59Z'));
        $this->getJson('/api/v1/notifications')->assertOk()->assertJsonCount(0, 'data');
        $this->travelTo(CarbonImmutable::parse('2026-03-08T16:00:00Z'));
        $this->assertSame(0, $scheduler->run());
        $this->getJson('/api/v1/notifications')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $id)->assertJsonPath('data.0.read_at', null);
        $this->getJson('/api/v1/notifications?view=snoozed')->assertOk()->assertJsonCount(0, 'data');
        $this->getJson('/api/v1/dashboard')->assertOk()->assertJsonPath('data.unread_notifications', 1);
        $this->putJson($snooze, ['duration' => 'hour'])->assertNoContent();
        Sanctum::actingAs(User::factory()->create());
        $this->putJson($snooze, ['duration' => 'clear'])->assertNotFound();
        $this->getJson('/api/v1/notifications?view=snoozed')->assertOk()->assertJsonCount(0, 'data');
        Sanctum::actingAs($owner);
        $this->putJson($snooze, ['duration' => 'clear'])->assertNoContent();
        $this->getJson('/api/v1/notifications')->assertOk()->assertJsonPath('data.0.id', $id)->assertJsonPath('data.0.snoozed_until', null);
        $this->assertDatabaseCount('notifications', 1);
    }

    public function test_retries_generate_each_occurrence_and_reminder_once(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-04-03T12:00:00Z'));
        $user = User::factory()->create();
        $user->preference()->create(['modules' => ['tasks', 'finance'], 'reminders_enabled' => true]);
        Sanctum::actingAs($user);
        $tag = $this->postJson('/api/v1/tags', ['name' => 'Home'])->assertCreated()->json('data.id');
        $task = $this->postJson('/api/v1/tasks', [
            'title' => 'Feed plants', 'due_on' => '2026-04-02', 'due_time' => '12:00', 'recurrence' => 'daily', 'remind_minutes' => 0, 'tag_ids' => [$tag],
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
        $this->assertDatabaseHas('task_tag', ['task_id' => $copy->id, 'tag_id' => $tag]);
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

    #[DataProvider('schedulerTimezones')]
    public function test_weekly_reviews_and_project_and_budget_alerts_respect_quiet_hours_and_deduplicate(string $timezone): void
    {
        config(['lifeos.mail_enabled' => false]);
        $this->travelTo(CarbonImmutable::parse('2026-11-20 14:00:00', $timezone));
        $owner = User::factory()->create();
        $owner->preference()->create([
            'timezone' => $timezone, 'quiet_start' => '22:00', 'quiet_end' => '10:00',
            'reminders_enabled' => true, 'email_notifications' => true,
        ]);
        Sanctum::actingAs($owner);
        $save = fn ($path, $body) => $this->postJson('/api/v1/'.$path, $body)->assertCreated()->json('data.id');
        $save('tasks', ['title' => 'Finished the outline', 'status' => 'completed']);
        $project = $save('projects', ['title' => 'Submit proposal', 'due_on' => '2026-11-24', 'status' => 'active']);
        $save('projects', ['title' => 'Old draft', 'due_on' => '2026-11-24', 'status' => 'completed']);
        $account = $save('accounts', ['title' => 'Cash', 'kind' => 'cash', 'currency' => 'MAD']);
        $category = $save('categories', ['name' => 'Books', 'module' => 'finance']);
        $budget = $save('budgets', ['category_id' => $category, 'currency' => 'MAD', 'month_on' => '2026-11-01', 'amount_minor' => 1000]);
        $save('transactions', ['title' => 'Reader', 'account_id' => $account, 'category_id' => $category, 'kind' => 'expense', 'amount_minor' => 800, 'occurred_on' => '2026-11-21']);
        $idle = User::factory()->create();
        $idle->preference()->create(['reminders_enabled' => true]);

        $scheduler = app(DispatchScheduledWork::class);
        $this->travelTo(CarbonImmutable::parse('2026-11-22 22:00:00', $timezone));
        $this->assertSame(0, $scheduler->run());
        $this->assertDatabaseCount('notifications', 0);
        $this->travelTo(CarbonImmutable::parse('2026-11-23 09:59:59', $timezone));
        $this->assertSame(0, $scheduler->run());
        $this->assertDatabaseCount('notifications', 0);
        $this->travelTo(CarbonImmutable::parse('2026-11-23 10:00:00', $timezone));
        $this->assertSame(0, $scheduler->run());
        $this->assertSame(0, $scheduler->run());

        $notices = collect($this->getJson('/api/v1/notifications')->assertOk()->assertJsonCount(3, 'data')->json('data'))->pluck('data')->keyBy('source');
        $this->assertSame($project, $notices['projects']['record_id']);
        $this->assertSame($budget, $notices['budgets']['record_id']);
        $this->assertSame('2026-11-16', $notices['weekly-review']['week_start']);
        $this->assertSame(1, $notices['weekly-review']['summary']['tasks']);
        $this->assertDatabaseCount('reminders', 3);
        $this->assertDatabaseCount('jobs', 0);
        $this->assertSame(0, $idle->notifications()->count());
    }

    public static function schedulerTimezones(): array
    {
        return [
            'Morocco' => ['Africa/Casablanca'],
            'UTC' => ['UTC'],
            'quarter-hour offset' => ['Asia/Kathmandu'],
        ];
    }

    public function test_recurrence_reads_are_batched_for_an_owner(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-20T14:00:00Z'));
        $user = User::factory()->create();
        DB::table('tasks')->insert(array_fill(0, 12, [
            'user_id' => $user->id, 'title' => 'Future task', 'due_on' => '2026-11-21', 'recurrence' => 'daily',
        ]));
        $account = DB::table('financial_accounts')->insertGetId([
            'user_id' => $user->id, 'title' => 'Cash', 'kind' => 'cash', 'currency' => 'MAD',
        ]);
        DB::table('recurring_expenses')->insert(array_fill(0, 5, [
            'user_id' => $user->id, 'account_id' => $account, 'title' => 'Future expense', 'amount_minor' => 52,
            'due_on' => '2026-11-21', 'recurrence' => 'monthly',
        ]));
        DB::enableQueryLog();
        try {
            $this->assertSame(0, app(DispatchScheduledWork::class)->run());
            $reads = collect(DB::getQueryLog())->filter(fn ($query) => str_contains($query['query'], 'recurrence_occurrences'));
            $this->assertCount(1, $reads);
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
        $this->assertDatabaseCount('tasks', 12);
        $this->assertDatabaseCount('financial_transactions', 0);
    }
}
