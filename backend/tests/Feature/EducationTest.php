<?php

namespace Tests\Feature;

use App\Models\User;
use Carbon\CarbonImmutable as Date;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EducationTest extends TestCase
{
    use RefreshDatabase;

    public function test_upcoming_study_sessions_use_local_dates_and_leave_totals_until_completed(): void
    {
        $this->travelTo(Date::parse('2026-11-18T02:00:00Z'));
        $owner = User::factory()->create();
        $owner->preference()->create(['timezone' => 'America/Toronto']);
        Sanctum::actingAs($owner);
        $course = $this->postJson('/api/v1/courses', ['title' => 'Chemistry'])->assertCreated()->json('data.id');
        $path = '/api/v1/study-sessions';
        $data = ['title' => 'Revise kinetic theory', 'course_id' => $course, 'minutes' => 30];
        $this->postJson($path, $data + ['due_on' => '2026-11-16', 'completed' => false])->assertCreated();
        $this->postJson($path, $data + ['due_on' => '2026-11-19', 'completed' => true])->assertCreated();
        $later = $this->postJson($path, $data + ['due_on' => '2026-11-20', 'completed' => false])->assertCreated()->json('data.id');
        $today = $this->postJson($path, $data + ['due_on' => '2026-11-17', 'completed' => false])->assertCreated()->json('data.id');

        $this->getJson($path.'?upcoming=1&course_id='.$course)->assertOk()->assertJsonCount(2, 'data')
            ->assertJsonPath('data.0.id', $today)->assertJsonPath('data.0.course_title', 'Chemistry')->assertJsonPath('data.1.id', $later);
        $this->getJson('/api/v1/analytics?period=week')->assertOk()->assertJsonPath('data.study_minutes', 0);
        $this->putJson($path.'/'.$today, $data + ['due_on' => '2026-11-17', 'completed' => true])->assertOk();
        $this->getJson('/api/v1/analytics?period=week')->assertOk()->assertJsonPath('data.study_minutes', 30);
        $this->getJson($path.'?upcoming=1')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $later);
        Sanctum::actingAs(User::factory()->create());
        $this->getJson($path.'?upcoming=1&course_id='.$course)->assertOk()->assertJsonCount(0, 'data');
    }
}
