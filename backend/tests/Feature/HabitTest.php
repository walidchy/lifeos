<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class HabitTest extends TestCase
{
    use RefreshDatabase;

    public function test_check_ins_are_idempotent_and_streak_follows_the_local_schedule(): void
    {
        $this->travelTo(CarbonImmutable::parse('2026-03-12T00:30:00Z'));
        $user = User::factory()->create();
        $user->preference()->create(['timezone' => 'America/Los_Angeles']);
        Sanctum::actingAs($user);
        $id = $this->postJson('/api/v1/habits', [
            'title' => 'Read', 'start_on' => '2026-03-09', 'kind' => 'numeric', 'target' => 20, 'frequency' => 'custom', 'weekdays' => [1, 3],
        ])->assertCreated()->json('data.id');
        foreach (['2026-03-09', '2026-03-11', '2026-03-11'] as $day) {
            $this->putJson('/api/v1/habits/'.$id.'/completion', ['date' => $day, 'value' => 20])->assertOk();
        }
        $this->putJson('/api/v1/habits/'.$id.'/completion', ['date' => '2026-03-10', 'value' => 20])->assertUnprocessable();
        $this->assertDatabaseCount('habit_completions', 2);
        $this->getJson('/api/v1/habit-summary')->assertOk()->assertJsonPath('data.0.date', '2026-03-11')->assertJsonPath('data.0.current_streak', 2)->assertJsonPath('data.0.week.done', 2);
    }
}
