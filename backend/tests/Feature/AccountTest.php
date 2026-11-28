<?php

namespace Tests\Feature;

use App\Jobs\SendReminderEmail;
use App\Models\User;
use App\Notifications\WorkspaceReminder;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Str;
use Tests\TestCase;

class AccountTest extends TestCase
{
    use RefreshDatabase;

    public function test_account_can_register_onboard_export_and_delete(): void
    {
        $this->withHeaders(['Origin' => 'http://127.0.0.1:5173']);
        $this->getJson('/api/v1/dashboard')->assertUnauthorized();
        $this->postJson('/api/v1/auth/register', [
            'name' => 'Sam Morgan', 'email' => 'Sam@example.test', 'password' => 'a-password-of-10',
        ])->assertCreated()->assertJsonPath('data.email', 'sam@example.test');
        $this->putJson('/api/v1/me/preferences', [
            'preferred_name' => 'Sam', 'timezone' => 'Africa/Casablanca', 'language' => 'fr', 'currency' => 'MAD', 'onboarded' => true,
            'modules' => ['tasks', 'calendar', 'finance', 'habits'],
        ])->assertOk()->assertJsonPath('data.preference.language', 'fr');
        $this->getJson('/api/v1/dashboard')->assertOk()->assertJsonPath('data.task_count', 0)->assertJsonPath('data.events', []);
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonMissingPath('account.password');
        $this->deleteJson('/api/v1/me', ['password' => 'wrong'])->assertUnprocessable();
        $this->deleteJson('/api/v1/me', ['password' => 'a-password-of-10'])->assertNoContent();
        $this->assertDatabaseMissing('users', ['email' => 'sam@example.test']);
        $this->assertDatabaseCount('user_preferences', 0);
        $this->assertDatabaseCount('categories', 0);
    }

    public function test_emails_for_password_reset_are_opt_in_and_do_not_reveal_account_existence(): void
    {
        Notification::fake();
        $user = User::factory()->create();
        $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertStatus(503);
        config(['lifeos.mail_enabled' => true]);
        $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertNoContent();
        $this->postJson('/api/v1/auth/forgot-password', ['email' => 'unknown@example.test'])->assertNoContent();
        Notification::assertSentTo($user, \Illuminate\Auth\Notifications\ResetPassword::class);
    }

    public function test_argon_hashes_the_entire_password_and_upgrades_safe_legacy_credentials(): void
    {
        $prefix = str_repeat('é', 36);
        $email = 'argon@example.test';
        $this->postJson('/api/v1/auth/register', ['name' => 'Argon Tester', 'email' => $email, 'password' => $prefix.'real'])->assertCreated();
        $this->assertSame('argon2id', password_get_info(User::whereEmail($email)->firstOrFail()->password)['algoName']);
        $this->postJson('/api/v1/auth/logout')->assertNoContent();
        $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => $prefix.'other'])->assertUnprocessable();
        $this->postJson('/api/v1/auth/login', ['email' => $email, 'password' => $prefix.'real'])->assertOk();
        $this->postJson('/api/v1/auth/logout')->assertNoContent();

        $legacy = User::factory()->create();
        DB::table('users')->where('id', $legacy->id)->update(['password' => password_hash('legacy-passphrase', PASSWORD_BCRYPT, ['cost' => 4])]);
        $this->postJson('/api/v1/auth/login', ['email' => $legacy->email, 'password' => 'legacy-passphrase'])->assertOk();
        $this->assertSame('argon2id', password_get_info($legacy->fresh()->password)['algoName']);
        $this->postJson('/api/v1/auth/logout')->assertNoContent();

        $ambiguous = User::factory()->create();
        DB::table('users')->where('id', $ambiguous->id)->update(['password' => password_hash($prefix.'old', PASSWORD_BCRYPT, ['cost' => 4])]);
        $this->postJson('/api/v1/auth/login', ['email' => $ambiguous->email, 'password' => $prefix])->assertUnprocessable();
        $this->postJson('/api/v1/auth/login', ['email' => $ambiguous->email, 'password' => $prefix.'different'])->assertUnprocessable();
    }

    public function test_real_reset_token_is_single_use_and_revokes_sessions_and_tokens(): void
    {
        Notification::fake();
        config(['lifeos.mail_enabled' => true]);
        $user = User::factory()->create();
        $user->createToken('old device');
        DB::table('sessions')->insert(['id' => 'old-session', 'user_id' => $user->id, 'payload' => '', 'last_activity' => now()->timestamp]);
        $this->postJson('/api/v1/auth/forgot-password', ['email' => $user->email])->assertNoContent();
        $token = Notification::sent($user, ResetPassword::class)->sole()->token;
        $password = 'new long password for reset';
        $data = ['email' => $user->email, 'token' => $token, 'password' => $password, 'password_confirmation' => $password];
        $this->postJson('/api/v1/auth/reset-password', array_replace($data, ['token' => 'invalid']))->assertUnprocessable();
        $this->postJson('/api/v1/auth/reset-password', $data)->assertNoContent();
        $this->postJson('/api/v1/auth/reset-password', $data)->assertUnprocessable();
        $this->assertDatabaseMissing('sessions', ['id' => 'old-session']);
        $this->assertDatabaseCount('personal_access_tokens', 0);
        $this->travel(1)->minutes();
        $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => 'password'])->assertUnprocessable();
        $this->postJson('/api/v1/auth/login', ['email' => $user->email, 'password' => $password])->assertOk();
    }

    public function test_deleted_account_leaves_only_an_opaque_reference_in_reminder_jobs(): void
    {
        $user = User::factory()->create();
        $user->preference()->create(['email_notifications' => true]);
        $notice = (string) Str::uuid();
        $user->notifications()->create(['id' => $notice, 'type' => WorkspaceReminder::class, 'data' => ['title' => 'Private reminder']]);
        config(['queue.default' => 'database', 'lifeos.mail_enabled' => true]);
        SendReminderEmail::dispatch($notice);
        $payload = DB::table('jobs')->value('payload');
        $this->assertNotNull($payload);
        $this->assertStringNotContainsString('Private reminder', $payload);
        $this->assertStringNotContainsString($user->email, $payload);
        $this->assertStringNotContainsString($notice, $payload);

        $this->actingAs($user)->deleteJson('/api/v1/me', ['password' => 'password'])->assertNoContent();
        $this->assertDatabaseMissing('notifications', ['id' => $notice]);
        Notification::fake();
        (new SendReminderEmail($notice))->handle();
        Notification::assertNothingSent();
    }

    public function test_privacy_migration_only_purges_legacy_reminder_queue_payloads(): void
    {
        $time = now()->timestamp;
        config(['queue.default' => 'database']);
        SendReminderEmail::dispatch((string) Str::uuid());
        $legacy = json_encode(['data' => ['commandName' => SendReminderEmail::class, 'command' => 'O:old format included a private title']]);
        $other = json_encode(['data' => ['commandName' => 'OtherApplicationJob', 'command' => 'O:unrelated']]);
        DB::table('jobs')->insert(['queue' => 'default', 'payload' => $legacy, 'attempts' => 0, 'available_at' => $time, 'created_at' => $time]);
        foreach ([$legacy, $other] as $payload) {
            DB::table('failed_jobs')->insert(['uuid' => (string) Str::uuid(), 'connection' => 'database', 'queue' => 'default', 'payload' => $payload, 'exception' => 'Test failure']);
        }
        $migration = require database_path('migrations/2026_01_01_000500_remove_legacy_reminder_payloads.php');
        $migration->up();
        $this->assertDatabaseMissing('jobs', ['payload' => $legacy]);
        $this->assertDatabaseMissing('failed_jobs', ['payload' => $legacy]);
        $this->assertDatabaseHas('failed_jobs', ['payload' => $other]);
        $this->assertDatabaseCount('jobs', 1);
    }

    public function test_api_validation_and_new_account_preferences_support_french(): void
    {
        $this->withHeader('Accept-Language', 'fr-FR');
        $this->postJson('/api/v1/auth/register', ['email' => 'sam@example.test', 'password' => 'local-test-password'])
            ->assertUnprocessable()->assertJsonPath('errors.name.0', 'Le champ nom est obligatoire.');
        $this->postJson('/api/v1/auth/register', ['name' => 'Sam', 'email' => 'sam@example.test', 'password' => 'local-test-password'])
            ->assertCreated()->assertJsonPath('data.preference.language', 'fr');
        $this->assertDatabaseHas('categories', ['name' => 'Alimentation', 'module' => 'finance']);
    }
}
