<?php

namespace Tests\Feature;

use App\Models\User;
use App\Support\Resources;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RecordSecurityTest extends TestCase
{
    use RefreshDatabase;

    public function test_all_generic_resources_are_private_and_ignore_server_managed_attributes(): void
    {
        $owner = User::factory()->create();
        $outsider = User::factory()->create();
        Sanctum::actingAs($owner);
        $base = '/api/v1/';
        $ids = [];
        $bodies = [];
        $override = ['id' => 999999, 'user_id' => $outsider->id, 'created_at' => '2000-01-01', 'updated_at' => '2000-01-01'];
        $range = ['start_on' => '2026-01-01', 'due_on' => '2026-12-31'];
        $day = ['due_on' => '2026-05-01'];
        $resources = [
            'categories' => fn () => ['name' => 'Food', 'module' => 'finance'],
            'tags' => fn () => ['name' => 'Private'],
            'projects' => fn () => $range,
            'goals' => fn () => [],
            'academic-years' => fn () => $range,
            'semesters' => function () use (&$ids, $range) { return $range + ['academic_year_id' => $ids['academic-years']]; },
            'professors' => fn () => [],
            'courses' => function () use (&$ids) { return ['semester_id' => $ids['semesters']]; },
            'accounts' => fn () => ['kind' => 'bank', 'currency' => 'EUR'],
            'tasks' => function () use (&$ids) { return ['tag_ids' => [$ids['tags']]]; },
            'events' => fn () => ['starts_at' => '2026-05-01T09:00'],
            'milestones' => function () use (&$ids) { return ['project_id' => $ids['projects']]; },
            'goal-milestones' => function () use (&$ids) { return ['goal_id' => $ids['goals']]; },
            'transactions' => function () use (&$ids) { return ['account_id' => $ids['accounts'], 'kind' => 'expense', 'amount_minor' => 125, 'occurred_on' => '2026-05-01']; },
            'budgets' => function () use (&$ids) { return ['category_id' => $ids['categories'], 'currency' => 'EUR', 'month_on' => '2026-05-01', 'amount_minor' => 250]; },
            'subscriptions' => function () use (&$ids, $day) { return $day + ['account_id' => $ids['accounts'], 'recurrence' => 'monthly', 'amount_minor' => 150]; },
            'savings' => fn () => ['currency' => 'EUR', 'target_minor' => 250],
            'habits' => fn () => ['frequency' => 'daily', 'start_on' => '2026-05-01'],
            'classes' => function () use (&$ids) { return ['course_id' => $ids['courses'], 'weekday' => 1, 'starts_time' => '09:00', 'ends_time' => '10:00']; },
            'assignments' => function () use (&$ids, $day) { return $day + ['course_id' => $ids['courses']]; },
            'exams' => function () use (&$ids, $day) { return $day + ['course_id' => $ids['courses']]; },
            'grades' => function () use (&$ids) { return ['course_id' => $ids['courses'], 'score' => 15, 'maximum' => 20]; },
            'study-sessions' => function () use (&$ids, $day) { return $day + ['course_id' => $ids['courses'], 'minutes' => 30]; },
            'journal' => fn () => ['entry_on' => '2026-05-01'],
            'notes' => function () use (&$ids) { return ['course_id' => $ids['courses'], 'tag_ids' => [$ids['tags']]]; },
        ];
        $this->assertEqualsCanonicalizing(array_keys(Resources::MAP), array_keys($resources));
        foreach ($resources as $resource => $fields) {
            $body = $fields() + ['title' => 'Private record'];
            $bodies[$resource] = $body;
            $ids[$resource] = $this->postJson($base.$resource, $body + $override)->assertCreated()->assertJsonMissingPath('data.user_id')->json('data.id');
            $this->assertNotSame(999999, $ids[$resource]);
            $this->putJson($base.$resource.'/'.$ids[$resource], $body + $override)->assertOk();
            $this->assertDatabaseHas(Resources::MAP[$resource], ['id' => $ids[$resource], 'user_id' => $owner->id]);
            $this->assertDatabaseMissing(Resources::MAP[$resource], ['id' => $ids[$resource], 'created_at' => '2000-01-01']);
        }

        Sanctum::actingAs($outsider);
        foreach ($ids as $resource => $id) {
            $this->getJson($base.$resource)->assertOk()->assertJsonCount(0, 'data');
            $path = $base.$resource.'/'.$id;
            $this->getJson($path)->assertNotFound();
            $this->putJson($path, $bodies[$resource])->assertNotFound();
            $this->deleteJson($path)->assertNotFound();
        }
        $this->postJson($base.'tasks', ['title' => 'Forbidden', 'tag_ids' => [$ids['tags']]])->assertUnprocessable();
        $this->putJson($base.'tasks/0', ['title' => 'Invalid resource ID'])->assertNotFound();
        $this->postJson($base.'tasks/bulk', ['action' => 'delete', 'ids' => [$ids['tasks']]])->assertNotFound();
        $this->getJson($base.'jobs')->assertNotFound();
    }
}
