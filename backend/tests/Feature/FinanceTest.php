<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class FinanceTest extends TestCase
{
    use RefreshDatabase;

    public function test_transfers_change_account_balances_without_altering_cash_flow_or_mixing_currency(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $save = fn ($path, $body) => $this->postJson('/api/v1/'.$path, $body)->assertCreated()->json('data.id');
        $day = now('UTC')->toDateString();
        $cash = $save('accounts', ['title' => 'Cash', 'kind' => 'cash', 'currency' => 'MAD', 'opening_minor' => 101]);
        $bank = $save('accounts', ['title' => 'Bank', 'kind' => 'bank', 'currency' => 'MAD', 'opening_minor' => 500]);
        $euros = $save('accounts', ['title' => 'Euro cash', 'kind' => 'cash', 'currency' => 'EUR', 'opening_minor' => 10000]);
        $base = ['account_id' => $cash, 'occurred_on' => $day];
        $save('transactions', ['title' => 'Deposit', 'kind' => 'income', 'amount_minor' => 1299] + $base);
        $save('transactions', ['title' => 'Groceries', 'kind' => 'expense', 'amount_minor' => 277] + $base);
        $save('transactions', ['title' => 'Move cash', 'kind' => 'transfer', 'amount_minor' => 101, 'destination_id' => $bank] + $base);
        $this->postJson('/api/v1/transactions', ['title' => 'Invalid transfer', 'kind' => 'transfer', 'amount_minor' => 100, 'destination_id' => $euros] + $base)->assertUnprocessable();
        $this->getJson('/api/v1/finance')->assertOk()
            ->assertJsonPath('data.monthly.MAD.income', 1299)->assertJsonPath('data.monthly.MAD.expense', 277)
            ->assertJsonPath('data.accounts.0.balance_minor', 1022)->assertJsonPath('data.accounts.1.balance_minor', 601)
            ->assertJsonPath('data.balances.MAD', 1623)->assertJsonPath('data.balances.EUR', 10000);
        $this->deleteJson('/api/v1/accounts/'.$cash)->assertUnprocessable();
        $this->getJson('/api/v1/dashboard')->assertJsonPath('data.finance.monthly.MAD.expense', 277);
    }

    public function test_csv_import_is_exact_and_atomic(): void
    {
        Sanctum::actingAs(User::factory()->create());
        $this->postJson('/api/v1/accounts', ['title' => 'Cash', 'kind' => 'cash', 'currency' => 'MAD'])->assertCreated();
        $header = "date,kind,title,amount,account,destination,category\n";
        $valid = "2026-03-04,expense,Coffee,0.31,Cash,,\n";
        $this->post('/api/v1/finance/csv', ['file' => UploadedFile::fake()->createWithContent('invalid.csv', $header.$valid."2026-03-04,expense,Snacks,0.155,Cash,,\n")], ['Accept' => 'application/json'])->assertUnprocessable();
        $this->assertDatabaseCount('financial_transactions', 0);
        $this->assertDatabaseCount('financial_imports', 0);
        $this->post('/api/v1/finance/csv', ['file' => UploadedFile::fake()->createWithContent('valid.csv', $header.$valid)], ['Accept' => 'application/json'])->assertCreated()->assertJsonPath('data.imported', 1);
        $this->post('/api/v1/finance/csv', ['file' => UploadedFile::fake()->createWithContent('same-file-with-another-name.csv', $header.$valid)], ['Accept' => 'application/json'])->assertOk()->assertJsonPath('data.imported', 0)->assertJsonPath('data.duplicate', true);
        $this->assertDatabaseCount('financial_transactions', 1);
        $this->assertDatabaseHas('financial_transactions', ['amount_minor' => 31]);
        $this->get('/api/v1/finance/csv')->assertDownload('transactions.csv');
    }

    public function test_transaction_currency_is_returned_when_its_account_is_outside_the_first_page(): void
    {
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $account = $this->postJson('/api/v1/accounts', ['title' => 'Old euro account', 'kind' => 'cash', 'currency' => 'EUR'])->assertCreated()->json('data.id');
        \Illuminate\Support\Facades\DB::table('financial_accounts')->insert(array_fill(0, 100, [
            'user_id' => $user->id, 'title' => 'Another account', 'kind' => 'bank', 'currency' => 'MAD',
        ]));
        $this->assertNotContains($account, array_column($this->getJson('/api/v1/accounts?limit=100')->assertOk()->json('data'), 'id'));
        $transaction = $this->postJson('/api/v1/transactions', [
            'title' => 'Coffee in euros', 'account_id' => $account, 'kind' => 'expense', 'amount_minor' => 240, 'occurred_on' => '2026-11-15',
        ])->assertCreated()->assertJsonPath('data.currency', 'EUR')->json('data.id');
        $this->getJson('/api/v1/transactions')->assertOk()->assertJsonPath('data.0.id', $transaction)
            ->assertJsonPath('data.0.currency', 'EUR')->assertJsonPath('data.0.account_title', 'Old euro account');
    }

    public function test_budget_reports_use_the_category_month_and_currency(): void
    {
        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-11-27T12:00:00Z'));
        Sanctum::actingAs(User::factory()->create());
        $save = fn ($path, $body) => $this->postJson('/api/v1/'.$path, $body)->assertCreated()->json('data.id');
        $food = $save('categories', ['name' => 'Food', 'module' => 'finance']);
        $cash = $save('accounts', ['title' => 'Cash', 'kind' => 'cash', 'currency' => 'MAD']);
        $other = $save('accounts', ['title' => 'Other', 'kind' => 'cash', 'currency' => 'EUR']);
        $save('budgets', ['category_id' => $food, 'currency' => 'MAD', 'month_on' => '2026-11-01', 'amount_minor' => 4000]);
        foreach ([[$cash, '2026-11-12', 2735], [$other, '2026-11-12', 150], [$cash, '2026-10-12', 100]] as [$account, $date, $amount]) {
            $save('transactions', [
                'title' => 'Meal', 'account_id' => $account, 'category_id' => $food, 'kind' => 'expense',
                'occurred_on' => $date, 'amount_minor' => $amount,
            ]);
        }
        $this->getJson('/api/v1/finance')->assertOk()->assertJsonPath('data.budgets.0.spent_minor', 2735);
        $this->getJson('/api/v1/analytics?period=year')->assertOk()->assertJsonPath('data.budgets.0.spent_minor', 2735)
            ->assertJsonPath('data.budgets.0.month_on', '2026-11-01');
    }
}
