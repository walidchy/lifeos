<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FocusTest extends TestCase
{
    use RefreshDatabase;

    public function test_focus_persists_across_pause_resume_and_elapsed_reads(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-11-30T04:59:00Z'));
        $user = User::factory()->create();
        $user->preference()->create(['timezone' => 'America/Toronto']);
        Sanctum::actingAs($user);
        $task = $this->postJson('/api/v1/tasks', ['title' => 'Review chapter'])->assertCreated()->json('data.id');
        $course = $this->postJson('/api/v1/courses', ['title' => 'Literature'])->assertCreated()->json('data.id');

        $session = $this->postJson('/api/v1/focus/sessions', ['kind' => 'focus', 'minutes' => 2, 'task_id' => $task, 'course_id' => $course])
            ->assertCreated()->assertJsonPath('data.ends_at', '2026-11-30T05:01:00+00:00')->assertJsonPath('data.study', true)->json('data.id');
        $this->postJson('/api/v1/focus/sessions', ['kind' => 'short_break', 'minutes' => 1])->assertConflict();
        $this->travel(35)->seconds();
        $path = '/api/v1/focus/sessions/'.$session;
        $this->patchJson($path, ['action' => 'pause'])->assertOk()->assertJsonPath('data.remaining_seconds', 85)->assertJsonPath('data.ends_at', null);
        $this->travel(5)->minutes();
        $this->getJson('/api/v1/focus')->assertOk()->assertJsonPath('data.active.id', $session)->assertJsonPath('data.active.remaining_seconds', 85);
        $this->patchJson($path, ['action' => 'resume'])->assertOk()->assertJsonPath('data.state', 'running')->assertJsonPath('data.ends_at', '2026-11-30T05:06:00+00:00');
        $this->travel(86)->seconds();

        $this->getJson('/api/v1/focus')->assertOk()->assertJsonPath('data.active', null)->assertJsonPath('data.history.data.0.state', 'completed')
            ->assertJsonPath('data.history.data.0.task_title', 'Review chapter')->assertJsonPath('data.history.data.0.course_title', 'Literature')
            ->assertJsonPath('data.totals.study_today', 120)->assertJsonPath('data.totals.study_week', 120);
        $this->assertDatabaseHas('focus_sessions', ['id' => $session, 'state' => 'running', 'finished_at' => null]);
        $this->artisan('lifeos:scheduled-work')->assertSuccessful();
        $this->assertDatabaseHas('focus_sessions', ['id' => $session, 'state' => 'completed', 'ends_at' => null]);
        $this->deleteJson('/api/v1/courses/'.$course)->assertNoContent();
        $this->getJson('/api/v1/focus')->assertOk()->assertJsonPath('data.history.data.0.course_id', null)->assertJsonPath('data.totals.study_today', 120);
    }

    public function test_focus_rejects_cross_user_links_and_keeps_breaks_out_of_study_totals(): void
    {
        $this->getJson('/api/v1/focus')->assertUnauthorized();
        $owner = User::factory()->create();
        Sanctum::actingAs($owner);
        $task = $this->postJson('/api/v1/tasks', ['title' => 'Private task'])->assertCreated()->json('data.id');
        $this->postJson('/api/v1/focus/sessions', ['kind' => 'long_break', 'minutes' => 61])->assertUnprocessable();
        $this->postJson('/api/v1/focus/sessions', ['kind' => 'long_break', 'minutes' => 1, 'task_id' => $task])->assertUnprocessable();
        $id = $this->postJson('/api/v1/focus/sessions', ['kind' => 'short_break', 'minutes' => 1])->assertCreated()->json('data.id');
        $this->travel(61)->seconds();
        $this->getJson('/api/v1/focus')->assertOk()->assertJsonPath('data.history.data.0.state', 'completed')->assertJsonPath('data.totals.focus_week', 0);
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonPath('focus_sessions.0.id', $id);

        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/focus')->assertOk()->assertJsonCount(0, 'data.history.data');
        $this->postJson('/api/v1/focus/sessions', ['kind' => 'focus', 'minutes' => 1, 'task_id' => $task])->assertUnprocessable();
        $this->patchJson('/api/v1/focus/sessions/'.$id, ['action' => 'cancel'])->assertNotFound();
    }

    public function test_cancelling_a_paused_timer_does_not_count_it_and_allows_a_new_start(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $id = $this->postJson('/api/v1/focus/sessions', ['kind' => 'focus', 'minutes' => 25, 'study' => true])->assertCreated()->json('data.id');
        $path = '/api/v1/focus/sessions/'.$id;
        $this->patchJson($path, ['action' => 'pause'])->assertOk();
        $this->patchJson($path, ['action' => 'cancel'])->assertOk()->assertJsonPath('data.state', 'cancelled');
        $this->patchJson($path, ['action' => 'resume'])->assertOk()->assertJsonPath('data.state', 'cancelled');
        $this->getJson('/api/v1/focus')->assertOk()->assertJsonPath('data.totals.study_week', 0);
        $this->postJson('/api/v1/focus/sessions', ['kind' => 'long_break', 'minutes' => 15])->assertCreated();
    }

    public function test_layout_and_daily_focus_goal_are_validated_and_persisted_per_owner(): void
    {
        $owner = User::factory()->create();
        Sanctum::actingAs($owner);
        $this->putJson('/api/v1/me/preferences', ['widget_sizes' => ['unknown' => 'wide']])->assertUnprocessable();
        $this->putJson('/api/v1/me/preferences', ['widget_sizes' => ['calendar' => 'unknown']])->assertUnprocessable();
        $this->putJson('/api/v1/me/preferences', ['focus_goal_minutes' => 721])->assertUnprocessable();
        $this->putJson('/api/v1/me/preferences', ['widgets' => ['calendar', 'tasks'], 'widget_sizes' => ['calendar' => 'wide'], 'focus_goal_minutes' => 90])->assertOk();
        $this->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.preference.widgets.0', 'calendar')
            ->assertJsonPath('data.preference.widget_sizes.calendar', 'wide')->assertJsonPath('data.preference.focus_goal_minutes', 90);

        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/me')->assertOk()->assertJsonPath('data.preference', null);

        Sanctum::actingAs($owner);
        $this->putJson('/api/v1/me/preferences', ['widget_sizes' => [], 'focus_goal_minutes' => null])->assertOk()
            ->assertJsonPath('data.preference.widget_sizes', [])->assertJsonPath('data.preference.focus_goal_minutes', null);
    }
}
