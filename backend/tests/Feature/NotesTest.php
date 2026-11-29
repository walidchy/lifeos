<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class NotesTest extends TestCase
{
    use RefreshDatabase;

    public function test_notes_search_filter_and_keep_owned_associations(): void
    {
        $owner = User::factory()->create();
        Sanctum::actingAs($owner);
        $save = fn ($resource, $data) => $this->postJson('/api/v1/'.$resource, $data)->assertCreated()->json('data.id');
        $tag = $save('tags', ['name' => 'Lecture']);
        $category = $save('categories', ['name' => 'Reading', 'module' => 'notes']);
        $wrongCategory = $save('categories', ['name' => 'Work', 'module' => 'tasks']);
        $course = $save('courses', ['title' => 'Literature']);
        $project = $save('projects', ['title' => 'Book project']);
        $goal = $save('goals', ['title' => 'Finish reading']);
        $path = '/api/v1/notes';
        $note = $save('notes', [
            'title' => 'Private chapter summary', 'description' => "## Analysis\n\nThe narrative changes in chapter three.",
            'category_id' => $category, 'tag_ids' => [$tag], 'course_id' => $course, 'project_id' => $project, 'goal_id' => $goal,
        ]);
        $save('notes', ['title' => 'Another note']);
        $this->postJson($path, ['title' => 'Wrong category', 'category_id' => $wrongCategory])->assertUnprocessable()->assertJsonValidationErrors('category_id');
        $this->getJson($path.'?q=narrative&tag_id='.$tag.'&category_id='.$category.'&course_id='.$course)->assertOk()->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.id', $note)->assertJsonPath('data.0.category_title', 'Reading')->assertJsonPath('data.0.course_title', 'Literature')
            ->assertJsonPath('data.0.project_title', 'Book project')->assertJsonPath('data.0.goal_title', 'Finish reading');
        $this->getJson('/api/v1/categories?module=notes&options=1')->assertOk()->assertJsonCount(1, 'data');
        $this->putJson($path.'/'.$note, ['title' => 'Updated private title'])->assertOk()->assertJsonPath('data.tag_ids', [$tag]);
        $this->putJson($path.'/'.$note, ['pinned' => true])->assertOk()->assertJsonPath('data.pinned', true);
        $this->getJson($path.'?sort=newest')->assertOk()->assertJsonPath('data.0.id', $note)->assertJsonPath('data.0.pinned', true);
        $this->get($path.'/'.$note.'/markdown')->assertOk()->assertHeader('Content-Type', 'text/markdown; charset=UTF-8')
            ->assertSee('# Updated private title')->assertSee('The narrative changes in chapter three.');
        $this->assertDatabaseHas('activity_logs', ['resource' => 'notes', 'resource_id' => $note, 'title' => null]);
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonFragment(['title' => 'Updated private title', 'tag_ids' => [$tag]]);

        Sanctum::actingAs(User::factory()->create());
        $this->get($path.'/'.$note.'/markdown')->assertNotFound();
        $this->getJson($path.'?q=narrative&tag_id='.$tag)->assertOk()->assertJsonCount(0, 'data');
        $this->postJson($path, [
            'title' => 'Cross-account references', 'category_id' => $category, 'tag_ids' => [$tag],
            'course_id' => $course, 'project_id' => $project, 'goal_id' => $goal,
        ])->assertUnprocessable()->assertJsonValidationErrors(['category_id', 'tag_ids.0', 'course_id', 'project_id', 'goal_id']);

        Sanctum::actingAs($owner);
        $this->deleteJson('/api/v1/courses/'.$course)->assertNoContent();
        $this->getJson($path.'/'.$note)->assertOk()->assertJsonPath('data.course_id', null)->assertJsonPath('data.tag_ids', [$tag]);
        $this->deleteJson($path.'/'.$note)->assertNoContent();
        $this->assertDatabaseMissing('knowledge_note_tag', ['knowledge_note_id' => $note]);
    }

    public function test_search_matches_accented_letters_without_case_dependence(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $note = $this->postJson('/api/v1/notes', ['title' => 'Équations', 'description' => 'Éléments du cours'])->assertCreated()->json('data.id');
        $task = $this->postJson('/api/v1/tasks', ['title' => 'Échéance vendredi'])->assertCreated()->json('data.id');
        $this->getJson('/api/v1/notes?q='.rawurlencode('équations'))->assertOk()->assertJsonPath('data.0.id', $note);
        $this->getJson('/api/v1/notes?q='.rawurlencode('éléments'))->assertOk()->assertJsonPath('data.0.id', $note);
        $this->getJson('/api/v1/search?q='.rawurlencode('échéance'))->assertOk()->assertJsonPath('data.tasks.0.id', $task);
    }

    public function test_workspace_search_respects_ownership_and_enabled_modules(): void
    {
        $owner = User::factory()->create();
        $owner->preference()->create(['modules' => ['finance']]);
        Sanctum::actingAs($owner);
        $save = fn ($resource, $data) => $this->postJson('/api/v1/'.$resource, $data)->assertCreated()->json('data.id');
        $note = $save('notes', ['title' => 'Chapter outline', 'description' => 'Équations avancées']);
        $account = $save('accounts', ['title' => 'Équations tuition', 'kind' => 'bank', 'currency' => 'MAD']);
        $subscription = $save('subscriptions', ['title' => 'Équations app', 'amount_minor' => 1200, 'account_id' => $account, 'due_on' => '2026-11-29', 'recurrence' => 'monthly']);
        $save('tasks', ['title' => 'Équations homework']);
        $path = '/api/v1/search?q='.rawurlencode('équations');
        $this->getJson($path)->assertOk()->assertJsonPath('data.notes.0', ['id' => $note, 'title' => 'Chapter outline'])
            ->assertJsonPath('data.accounts.0.id', $account)->assertJsonPath('data.subscriptions.0.id', $subscription)->assertJsonMissingPath('data.tasks');

        Sanctum::actingAs(User::factory()->create());
        $this->getJson($path)->assertOk()->assertJsonCount(0, 'data.notes')->assertJsonCount(0, 'data.accounts')->assertJsonCount(0, 'data.subscriptions');
    }
}
