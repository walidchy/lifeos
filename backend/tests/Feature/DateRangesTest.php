<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DateRangesTest extends TestCase
{
    use RefreshDatabase;

    public function test_project_partial_updates_respect_stored_dates_and_allow_clearing(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $id = $this->postJson('/api/v1/projects', ['title' => 'Plan', 'start_on' => '2026-10-01', 'due_on' => '2026-10-20'])->assertCreated()->json('data.id');
        $this->putJson('/api/v1/projects/'.$id, ['start_on' => '2026-11-01'])->assertUnprocessable()->assertJsonValidationErrors('due_on');
        $this->putJson('/api/v1/projects/'.$id, ['due_on' => '2026-09-30'])->assertUnprocessable()->assertJsonValidationErrors('due_on');
        $this->putJson('/api/v1/projects/'.$id, ['due_on' => null, 'start_on' => '2026-11-01'])->assertOk()->assertJsonPath('data.due_on', null);
    }

    public function test_semester_dates_are_validated_in_both_update_directions(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $year = $this->postJson('/api/v1/academic-years', ['title' => '2026', 'start_on' => '2026-01-01', 'due_on' => '2026-12-31'])->assertCreated()->json('data.id');
        $semester = ['title' => 'Term', 'academic_year_id' => $year, 'start_on' => '2026-02-01', 'due_on' => '2026-06-30'];
        $this->postJson('/api/v1/semesters', array_replace($semester, ['start_on' => '2025-12-31']))->assertUnprocessable()->assertJsonValidationErrors('start_on');
        $id = $this->postJson('/api/v1/semesters', $semester)->assertCreated()->json('data.id');
        $this->putJson('/api/v1/semesters/'.$id, ['due_on' => '2027-01-01'])->assertUnprocessable()->assertJsonValidationErrors('due_on');
        $this->putJson('/api/v1/academic-years/'.$year, ['start_on' => '2026-03-01'])->assertUnprocessable()->assertJsonValidationErrors('start_on');
        $this->putJson('/api/v1/academic-years/'.$year, ['due_on' => '2026-05-31'])->assertUnprocessable()->assertJsonValidationErrors('due_on');
        $this->putJson('/api/v1/semesters/'.$id, ['start_on' => '2026-01-01'])->assertOk();
    }
}
