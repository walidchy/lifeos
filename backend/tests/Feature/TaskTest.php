<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class TaskTest extends TestCase
{
    use RefreshDatabase;

    public function test_task_timeline_orders_owner_records_by_due_date_and_time_before_pagination(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/v1/tasks', ['title' => 'Another account', 'due_on' => '2026-01-04'])->assertCreated();
        Sanctum::actingAs(User::factory()->create());
        foreach ([
            ['title' => 'No deadline'],
            ['title' => 'Later in the day', 'due_on' => '2026-01-06', 'due_time' => '15:00'],
            ['title' => 'First on the day', 'due_on' => '2026-01-06', 'due_time' => '09:00'],
        ] as $task) {
            $this->postJson('/api/v1/tasks', $task)->assertCreated();
        }

        $this->getJson('/api/v1/tasks?sort=due&limit=2')->assertOk()->assertJsonPath('meta.total', 3)
            ->assertJsonPath('data.0.title', 'First on the day')->assertJsonPath('data.1.title', 'Later in the day');
        $this->getJson('/api/v1/tasks?sort=due&limit=2&page=2')->assertOk()->assertJsonPath('data.0.title', 'No deadline');
        $this->getJson('/api/v1/projects?sort=due')->assertUnprocessable();
    }

    public function test_tasks_filter_complete_archive_and_remain_private(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $day = now('UTC')->toDateString();
        $project = $this->postJson('/api/v1/projects', ['title' => 'Revision'])->assertCreated()->json('data.id');
        $task = $this->postJson('/api/v1/tasks', ['title' => 'Read chapter', 'due_on' => $day, 'project_id' => $project])->assertCreated()->assertJsonPath('data.project_id', $project)->json('data.id');
        $this->getJson('/api/v1/tasks?view=today')->assertJsonPath('data.0.title', 'Read chapter');
        $this->postJson('/api/v1/tasks/bulk', ['ids' => [$task], 'action' => 'complete'])->assertNoContent();
        $this->getJson('/api/v1/dashboard')->assertJsonPath('data.tasks_done', 1)->assertJsonPath('data.projects.0.progress', 100);
        $this->postJson('/api/v1/tasks/bulk', ['ids' => [$task], 'action' => 'archive'])->assertNoContent();
        $this->getJson('/api/v1/tasks?view=archived')->assertJsonPath('data.0.id', $task);
        $this->postJson('/api/v1/tasks/bulk', ['ids' => [$task], 'action' => 'restore'])->assertNoContent();
        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/v1/tasks/'.$task)->assertNotFound();
        $this->putJson('/api/v1/tasks/'.$task, ['title' => 'Other user change'])->assertNotFound();
        $this->deleteJson('/api/v1/tasks/'.$task)->assertNotFound();
        $this->postJson('/api/v1/tasks', ['title' => 'Try linking another user’s project', 'project_id' => $project])->assertUnprocessable();
        $this->postJson('/api/v1/tasks/bulk', ['ids' => [$task], 'action' => 'delete'])->assertNotFound();
    }

    public function test_task_order_works_and_circular_parent_links_are_invalid(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $a = $this->postJson('/api/v1/tasks', ['title' => 'Parent'])->assertCreated()->json('data.id');
        $b = $this->postJson('/api/v1/tasks', ['title' => 'Child', 'parent_id' => $a])->assertCreated()->assertJsonPath('data.parent_id', $a)->json('data.id');
        $this->putJson('/api/v1/tasks/'.$a, ['title' => 'Parent', 'parent_id' => $b])->assertUnprocessable();
        $this->putJson('/api/v1/tasks/order', ['ids' => [$a, $b]])->assertNoContent();
        $this->getJson('/api/v1/tasks')->assertJsonPath('data.0.id', $a)->assertJsonPath('data.1.id', $b);
    }

    public function test_dashboard_task_includes_tags_and_an_edit_can_preserve_or_clear_them(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $tag = $this->postJson('/api/v1/tags', ['name' => 'Keep me'])->assertCreated()->json('data.id');
        $task = $this->postJson('/api/v1/tasks', ['title' => 'Morning', 'due_on' => now('UTC')->toDateString(), 'tag_ids' => [$tag]])->assertCreated()->json('data.id');
        $this->getJson('/api/v1/dashboard')->assertOk()->assertJsonPath('data.tasks.0.tag_ids', [$tag]);
        $this->putJson('/api/v1/tasks/'.$task, ['title' => 'Renamed'])->assertOk()->assertJsonPath('data.tag_ids', [$tag]);
        $this->putJson('/api/v1/tasks/'.$task, ['title' => 'Renamed', 'tag_ids' => []])->assertOk()->assertJsonPath('data.tag_ids', []);
    }
}
