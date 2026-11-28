<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CalendarTest extends TestCase
{
    use RefreshDatabase;

    public function test_class_occurrences_and_ics_respect_semester_and_workspace_filters(): void
    {
        $user = User::factory()->create();
        $user->preference()->create(['modules' => ['calendar', 'education']]);
        Sanctum::actingAs($user);
        $save = fn ($path, $body) => $this->postJson('/api/v1/'.$path, $body)->assertCreated()->json('data.id');
        $year = $save('academic-years', ['title' => 'Year', 'start_on' => '2026-01-01', 'due_on' => '2026-12-31']);
        $term = $save('semesters', ['title' => 'Term', 'academic_year_id' => $year, 'start_on' => '2026-10-05', 'due_on' => '2026-10-12']);
        $course = $save('courses', ['title' => 'Biology', 'semester_id' => $term]);
        $save('classes', ['title' => 'Biology lab', 'course_id' => $course, 'weekday' => 1, 'starts_time' => '10:00', 'ends_time' => '12:00', 'location' => 'Room 3']);
        $save('events', ['title' => 'Biology meetup', 'starts_at' => '2026-10-10T12:00:00Z']);
        $save('tasks', ['title' => 'Biology homework', 'due_on' => '2026-10-10']);
        $range = '?from=2026-09-28&to=2026-10-19&q=biology';
        $result = $this->getJson('/api/v1/calendar'.$range.'&source=classes')->assertOk()->json('data');
        $this->assertSame(['2026-10-05', '2026-10-12'], array_column($result, 'local_date'));
        $this->assertSame('Biology', $result[0]['course_title']);
        $this->assertSame('Room 3', $result[0]['location']);
        $ics = $this->get('/api/v1/calendar/ics'.$range.'&source=classes')->assertOk()->getContent();
        $this->assertSame(2, substr_count($ics, 'SUMMARY:Biology lab'));
        $this->assertStringNotContainsString('meetup', $ics);
        $this->assertStringNotContainsString('homework', $this->get('/api/v1/calendar/ics'.$range)->getContent());
        $this->assertStringNotContainsString('Biology lab', $this->get('/api/v1/calendar/ics'.$range.'&source=events')->getContent());
    }

    public function test_recurring_calendar_events_keep_local_time_across_dst_and_export_ics(): void
    {
        $user = User::factory()->create();
        $user->preference()->create(['timezone' => 'Europe/Paris']);
        Sanctum::actingAs($user);
        $this->postJson('/api/v1/events', [
            'title' => 'Library, upstairs', 'timezone' => 'Europe/Paris', 'starts_at' => '2026-03-22T09:00',
            'ends_at' => '2026-03-22T10:00', 'recurrence' => 'weekly',
        ])->assertCreated();
        $data = $this->getJson('/api/v1/calendar?from=2026-03-22&to=2026-03-30')->assertOk()->assertJsonCount(2, 'data')->json('data');
        $this->assertSame('2026-03-22T08:00:00+00:00', $data[0]['starts_at']);
        $this->assertSame('2026-03-29T07:00:00+00:00', $data[1]['starts_at']);
        $this->assertNotSame($data[0]['uid'], $data[1]['uid']);
        $this->get('/api/v1/calendar/ics?from=2026-03-22&to=2026-03-30')->assertOk()
            ->assertHeader('Content-Type', 'text/calendar; charset=UTF-8')->assertSee('SUMMARY:Library\, upstairs', false);
    }
}
