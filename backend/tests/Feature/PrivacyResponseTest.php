<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PrivacyResponseTest extends TestCase
{
    use RefreshDatabase;

    public function test_maintenance_view_keeps_the_http_status_and_localizes_the_message(): void
    {
        config(['app.debug' => false]);
        Route::get('/test-maintenance-view', fn () => abort(503));
        $this->get('/test-maintenance-view')->assertStatus(503)->assertSee('LifeOS is temporarily unavailable');
        $this->get('/test-maintenance-view', ['Accept-Language' => 'fr'])->assertStatus(503)->assertSee('LifeOS est temporairement indisponible');
    }

    public function test_private_reads_and_exports_include_cache_protection(): void
    {
        Sanctum::actingAs(User::factory()->create());
        foreach (['me', 'dashboard', 'finance', 'journal', 'notes', 'finance/csv', 'me/export'] as $path) {
            $response = $this->get('/api/v1/'.$path, ['Accept' => 'application/json'])->assertOk();
            $this->assertTrue($response->headers->hasCacheControlDirective('private'), $path);
            $this->assertTrue($response->headers->hasCacheControlDirective('no-store'), $path);
        }
    }

    public function test_a_guest_is_refused_even_when_the_request_does_not_ask_for_json(): void
    {
        $this->get('/api/v1/me')->assertUnauthorized()->assertJson(['message' => 'Unauthenticated.']);
        $this->get('/api/v1/journal', ['Accept' => 'text/html'])->assertUnauthorized();
    }

    public function test_out_of_range_numeric_record_ids_return_not_found(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $overflow = PHP_INT_MAX.'0';
        $this->getJson('/api/v1/tasks/'.$overflow)->assertNotFound();
        $this->putJson('/api/v1/tasks/'.$overflow, ['title' => 'Example'])->assertNotFound();
        $this->deleteJson('/api/v1/tasks/'.$overflow)->assertNotFound();
        $this->patchJson('/api/v1/focus/sessions/'.$overflow, ['action' => 'pause'])->assertNotFound();
        $this->getJson('/api/v1/goal-progress/'.$overflow)->assertNotFound();
        $this->getJson('/api/v1/tasks/0')->assertNotFound();
        $this->getJson('/api/v1/tasks/'.PHP_INT_MAX)->assertNotFound();
    }
}
