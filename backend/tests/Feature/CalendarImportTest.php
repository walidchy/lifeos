<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CalendarImportTest extends TestCase
{
    use RefreshDatabase;

    public function test_ics_import_preserves_timings_and_is_idempotent_per_owner(): void
    {
        $owner = User::factory()->create();
        $owner->preference()->create(['timezone' => 'Europe/Paris']);
        $ical = <<<'ICS'
            BEGIN:VEVENT
            UID:lecture@example.test
            SUMMARY:Café\, bibli
             othèque
            DESCRIPTION:First line\nSecond\; line
            DTSTART;TZID=Europe/Paris:20260322T090000
            DTEND;TZID=Europe/Paris:20260322T100000
            RRULE:INTERVAL=1;FREQ=WEEKLY
            BEGIN:VALARM
            TRIGGER:-PT15M
            ACTION:DISPLAY
            DESCRIPTION:Ignored alert
            END:VALARM
            END:VEVENT
            BEGIN:VEVENT
            UID:break@example.test
            SUMMARY:Spring break
            DTSTART;VALUE=DATE:20260325
            DTEND;VALUE=DATE:20260327
            END:VEVENT
            BEGIN:VEVENT
            UID:removed@example.test
            STATUS:CANCELLED
            END:VEVENT
            ICS;
        $this->upload($ical)->assertUnauthorized();
        Sanctum::actingAs($owner);
        $this->upload($ical)->assertCreated()->assertExactJson(['data' => ['imported' => 2, 'duplicates' => 0, 'cancelled' => 1]]);
        $this->upload(str_replace('Café', 'Changed title', $ical), 'renamed.ics')
            ->assertOk()->assertExactJson(['data' => ['imported' => 0, 'duplicates' => 2, 'cancelled' => 1]]);
        $this->assertDatabaseCount('calendar_events', 2);
        $this->assertDatabaseHas('calendar_events', ['title' => 'Café, bibliothèque', 'description' => "First line\nSecond; line", 'remind_minutes' => null]);
        $range = '?from=2026-03-22&to=2026-03-30&source=events';
        $this->getJson('/api/v1/calendar'.$range)->assertOk()->assertJsonCount(3, 'data')
            ->assertJsonPath('data.0.starts_at', '2026-03-22T08:00:00+00:00')
            ->assertJsonPath('data.1.local_date', '2026-03-25')->assertJsonPath('data.1.local_end', '2026-03-26')
            ->assertJsonPath('data.2.starts_at', '2026-03-29T07:00:00+00:00');
        $this->get('/api/v1/calendar/ics'.$range)->assertOk()->assertSee('DTEND;VALUE=DATE:20260327', false);
        $this->getJson('/api/v1/events')->assertOk()->assertJsonMissingPath('data.0.ics_uid_hash');

        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/events')->assertOk()->assertJsonCount(0, 'data');
        $this->upload($ical)->assertCreated()->assertJsonPath('data.imported', 2);
        $this->assertDatabaseCount('calendar_events', 4);
    }

    public function test_invalid_ics_import_is_atomic(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $one = "BEGIN:VEVENT\nUID:valid\nSUMMARY:Valid meeting\nDTSTART:20261201T090000Z\nEND:VEVENT\n";
        $two = "BEGIN:VEVENT\nUID:next\nSUMMARY:Repeating meeting\nDTSTART:20261201T120000Z\nRRULE:FREQ=DAILY;COUNT=3\nEND:VEVENT";
        $this->upload($one.$two)->assertUnprocessable()->assertJsonValidationErrors('file')->assertSee('Calendar event 2');
        $this->upload(str_replace('20261201', '20260230', $one))->assertUnprocessable()->assertJsonValidationErrors('file');
        $this->upload(str_replace('DTSTART:', 'DTSTART;TZID=Unsupported/Zone:', $one))->assertUnprocessable()->assertJsonValidationErrors('file');
        $this->upload($one, 'upload.txt')->assertUnprocessable()->assertJsonValidationErrors('file');
        $this->assertDatabaseCount('calendar_events', 0);

        $this->upload($one.$one)->assertCreated()->assertJsonPath('data.imported', 1)->assertJsonPath('data.duplicates', 1);
        $this->assertDatabaseCount('calendar_events', 1);
    }

    private function upload(string $events, string $name = 'calendar.ics')
    {
        $content = "BEGIN:VCALENDAR\nVERSION:2.0\n".rtrim($events)."\nEND:VCALENDAR\n";

        return $this->post('/api/v1/calendar/ics', ['file' => UploadedFile::fake()->createWithContent($name, $content)], ['Accept' => 'application/json']);
    }
}
