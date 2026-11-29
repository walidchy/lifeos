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

    public function test_spending_report_drills_into_the_same_owned_currency_category_and_dates(): void
    {
        $this->travelTo(now('UTC')->setDate(2026, 3, 16));
        Sanctum::actingAs(User::factory()->create());
        $save = fn ($resource, $data) => $this->postJson('/api/v1/'.$resource, $data)->assertCreated()->json('data.id');
        $eur = $save('accounts', ['title' => 'Euro cash', 'kind' => 'cash', 'currency' => 'EUR']);
        $usd = $save('accounts', ['title' => 'Dollar cash', 'kind' => 'cash', 'currency' => 'USD']);
        $food = $save('categories', ['name' => 'Groceries', 'module' => 'finance']);
        foreach ([['Market', $eur, $food, '2026-03-10'], ['Earlier market', $eur, $food, '2026-02-23'],
            ['Dollar market', $usd, $food, '2026-03-10'], ['Uncategorized fare', $eur, null, '2026-03-12']] as [$title, $account, $category, $date]) {
            $save('transactions', ['title' => $title, 'kind' => 'expense', 'amount_minor' => 1250, 'account_id' => $account,
                'category_id' => $category, 'occurred_on' => $date]);
        }
        $save('budgets', ['category_id' => $food, 'currency' => 'EUR', 'month_on' => '2026-03-01', 'amount_minor' => 2000]);
        $save('budgets', ['category_id' => $food, 'currency' => 'EUR', 'month_on' => '2026-02-01', 'amount_minor' => 2000]);
        $this->getJson('/api/v1/finance?month=2026-03')->assertOk()
            ->assertJsonFragment(['category_id' => $food, 'currency' => 'EUR', 'amount_minor' => 1250])
            ->assertJsonPath('data.budgets.0.forecast', ['amount_minor' => 2422, 'elapsed_days' => 16, 'month_days' => 31]);
        $this->getJson('/api/v1/finance?month=2026-02')->assertOk()->assertJsonPath('data.budgets.0.forecast', null);
        $query = '/api/v1/transactions?kind=expense&currency=EUR&from=2026-03-01&to=2026-03-16';
        $this->getJson($query.'&category_id='.$food)->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Market');
        $this->getJson($query.'&uncategorized=1')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Uncategorized fare');
        $this->getJson('/api/v1/transactions?to=2026-03-01')->assertOk()->assertJsonCount(1, 'data');
        Sanctum::actingAs(User::factory()->create());
        $this->getJson($query.'&category_id='.$food)->assertOk()->assertJsonCount(0, 'data');
    }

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
        $this->getJson('/api/v1/transactions?kind=transfer')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Move cash');
        $this->getJson('/api/v1/transactions?kind=income&q=posit')->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.title', 'Deposit');
        $this->getJson('/api/v1/transactions?kind=fees')->assertUnprocessable();
        $this->deleteJson('/api/v1/accounts/'.$cash)->assertUnprocessable();
        $this->getJson('/api/v1/dashboard')->assertJsonPath('data.finance.monthly.MAD.expense', 277);
    }

    public function test_upcoming_payments_exclude_posted_entries_and_keep_each_currency_visible(): void
    {
        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-11-28T12:00:00Z'));
        Sanctum::actingAs(User::factory()->create());
        $save = fn ($path, $body) => $this->postJson('/api/v1/'.$path, $body)->assertCreated()->json('data.id');
        $cash = $save('accounts', ['title' => 'Cash', 'kind' => 'cash', 'currency' => 'MAD']);
        $bank = $save('accounts', ['title' => 'Euro bank', 'kind' => 'bank', 'currency' => 'EUR']);
        $save('subscriptions', ['title' => 'Daily routine', 'account_id' => $cash, 'amount_minor' => 110, 'due_on' => '2026-11-28', 'recurrence' => 'daily']);
        $eur = $save('subscriptions', ['title' => 'Euro software', 'account_id' => $bank, 'amount_minor' => 975, 'due_on' => '2026-12-22', 'recurrence' => 'monthly']);

        $this->artisan('lifeos:scheduled-work')->assertSuccessful();
        $payments = $this->getJson('/api/v1/finance')->assertOk()->assertJsonPath('data.monthly.MAD.expense', 110)->json('data.upcoming');
        $this->assertCount(21, $payments);
        $this->assertSame('2026-11-29', $payments[0]['date']);
        $this->assertSame($eur, $payments[20]['id']);
        $this->assertSame('EUR', $payments[20]['currency']);
        $this->assertSame(975, $payments[20]['amount_minor']);
    }

    public function test_resuming_a_subscription_does_not_charge_paused_days(): void
    {
        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-11-28T12:00:00Z'));
        $user = User::factory()->create();
        Sanctum::actingAs($user);
        $account = $this->postJson('/api/v1/accounts', ['title' => 'Cash', 'kind' => 'cash', 'currency' => 'MAD'])->assertCreated()->json('data.id');
        $fields = ['title' => 'Daily subscription', 'account_id' => $account, 'amount_minor' => 845, 'due_on' => '2026-11-28', 'recurrence' => 'daily'];
        $id = $this->postJson('/api/v1/subscriptions', $fields)->assertCreated()->json('data.id');
        $this->artisan('lifeos:scheduled-work')->assertSuccessful();

        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-11-29T12:00:00Z'));
        $this->putJson('/api/v1/subscriptions/'.$id, $fields + ['active' => false])->assertOk();
        $this->artisan('lifeos:scheduled-work')->assertSuccessful();

        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-12-02T12:00:00Z'));
        $this->putJson('/api/v1/subscriptions/'.$id, $fields + ['active' => true])->assertOk();
        $this->artisan('lifeos:scheduled-work')->assertSuccessful();
        $this->artisan('lifeos:scheduled-work')->assertSuccessful();
        $transactions = $this->getJson('/api/v1/transactions')->assertOk()->json('data');
        $this->assertSame(['2026-12-02', '2026-11-28'], array_column($transactions, 'occurred_on'));
        $this->assertSame([845, 845], array_column($transactions, 'amount_minor'));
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

    public function test_month_selection_matches_exact_trends_budgets_and_csv(): void
    {
        $this->travelTo(\Carbon\CarbonImmutable::parse('2026-11-15T12:00:00Z'));
        Sanctum::actingAs(User::factory()->create());
        $save = fn ($path, $body) => $this->postJson('/api/v1/'.$path, $body)->assertCreated()->json('data.id');
        $category = $save('categories', ['name' => 'Campus', 'module' => 'finance']);
        $cash = $save('accounts', ['title' => 'Cash', 'kind' => 'cash', 'currency' => 'MAD']);
        $bank = $save('accounts', ['title' => 'Bank', 'kind' => 'cash', 'currency' => 'MAD']);
        $eur = $save('accounts', ['title' => 'Euro account', 'kind' => 'bank', 'currency' => 'EUR']);
        $save('budgets', ['category_id' => $category, 'currency' => 'MAD', 'month_on' => '2026-10-01', 'amount_minor' => 1000]);
        $save('budgets', ['category_id' => $category, 'currency' => 'EUR', 'month_on' => '2026-10-01', 'amount_minor' => 200]);
        foreach ([
            [$cash, '2026-09-30', 25, 'Previous spending'],
            [$cash, '2026-10-31', 801, 'Last day expense'],
            [$eur, '2026-10-01', 201, 'Separate currency expense'],
            [$cash, '2026-11-15', 101, 'Current expense'],
            [$cash, '2026-11-16', 999, 'Future expense'],
        ] as [$account, $date, $amount, $title]) {
            $save('transactions', ['title' => $title, 'account_id' => $account, 'category_id' => $category,
                'kind' => 'expense', 'occurred_on' => $date, 'amount_minor' => $amount]);
        }
        $save('transactions', ['title' => 'Account transfer', 'account_id' => $cash, 'destination_id' => $bank,
            'kind' => 'transfer', 'occurred_on' => '2026-10-06', 'amount_minor' => 2000]);
        $period = '?month=2026-10';
        $report = $this->getJson('/api/v1/finance'.$period)->assertOk()
            ->assertJsonPath('data.report_through', '2026-10-31')->assertJsonCount(6, 'data.series')
            ->assertJsonPath('data.series.0.month', '2026-05')->assertJsonPath('data.series.5.month', '2026-10')
            ->assertJsonPath('data.monthly.MAD.expense', 801)->assertJsonPath('data.monthly.EUR.expense', 201)
            ->assertJsonPath('data.previous.MAD.expense', 25)->assertJsonPath('data.balances.MAD', -927)->json('data');
        $budgets = array_column($report['budgets'], 'status', 'currency');
        $this->assertSame('near', $budgets['MAD']);
        $this->assertSame('over', $budgets['EUR']);

        $csv = $this->get('/api/v1/finance/csv'.$period)->assertDownload('transactions.csv')->streamedContent();
        $this->assertStringContainsString('"Last day expense",8.01', $csv);
        $this->assertStringContainsString('"Account transfer",20.00', $csv);
        $this->assertStringNotContainsString('Previous spending', $csv);
        $this->assertStringNotContainsString('Current expense', $csv);
        $this->getJson('/api/v1/finance?month=2026-11')->assertOk()->assertJsonPath('data.monthly.MAD.expense', 101);
        $this->getJson('/api/v1/finance?month=2026-12')->assertUnprocessable();
        $this->getJson('/api/v1/finance/csv?month=2026-99')->assertUnprocessable();
    }
}
