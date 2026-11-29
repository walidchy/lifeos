<?php

namespace App\Services;

use App\Models\User;
use Carbon\CarbonImmutable as Date;
use Illuminate\Database\Query\JoinClause;
use Illuminate\Support\Facades\DB;

class Finance
{
    public function summary(User $user, Date $today, ?Date $month = null): array
    {
        $id = $user->id;
        $start = $month ?? $today->startOfMonth();
        $through = min($today, $start->endOfMonth()->startOfDay());
        $accounts = $this->balances($id, $today);
        $categories = DB::table('categories')->where('user_id', $id)->where('module', 'finance')->pluck('name', 'id');
        $spend = DB::table('financial_transactions AS t')
            ->join('financial_accounts AS a', 'a.id', '=', 't.account_id')->where('t.user_id', $id)->where('t.kind', 'expense')
            ->whereBetween('t.occurred_on', [$start->toDateString(), $through->toDateString()])
            ->selectRaw('a.currency, t.category_id, sum(t.amount_minor) AS amount_minor')->groupBy('a.currency', 't.category_id')->get();
        $expenses = $spend->keyBy(fn ($row) => $row->currency.':'.$row->category_id);
        $elapsedDays = $through->day;
        $monthDays = $start->daysInMonth;
        $budgets = DB::table('budgets')->where('user_id', $id)->where('month_on', $start->toDateString())->get()->map(function ($budget) use ($expenses, $categories, $elapsedDays, $monthDays) {
            $budget->category = $categories[$budget->category_id] ?? 'Other';
            $budget->spent_minor = (int) ($expenses->get($budget->currency.':'.$budget->category_id)?->amount_minor ?? 0);
            $budget->status = match (true) {
                $budget->spent_minor > $budget->amount_minor => 'over',
                $budget->spent_minor === (int) $budget->amount_minor => 'reached',
                $budget->spent_minor * 5 >= $budget->amount_minor * 4 => 'near',
                default => 'on_track',
            };
            $spent = $budget->spent_minor;
            $budget->forecast = $spent > 0 && $elapsedDays >= 7 && $elapsedDays < $monthDays ? [
                'amount_minor' => intdiv($spent, $elapsedDays) * $monthDays
                    + intdiv(($spent % $elapsedDays) * $monthDays + intdiv($elapsedDays, 2), $elapsedDays),
                'elapsed_days' => $elapsedDays,
                'month_days' => $monthDays,
            ] : null;

            return $budget;
        });
        $dueThrough = $today->addDays(30);
        $posted = DB::table('recurrence_occurrences')->where('user_id', $id)->where('source', 'subscriptions')
            ->whereBetween('occurrence_on', [$today->toDateString(), $dueThrough->toDateString()])
            ->get(['source_id', 'occurrence_on'])->groupBy('source_id')->map->pluck('occurrence_on', 'occurrence_on');
        $upcoming = collect();
        foreach (DB::table('recurring_expenses')->where('user_id', $id)->where('active', true)->get() as $row) {
            foreach (Recurrence::between(Date::parse($row->due_on, $today->timezone), $row->recurrence, $today, $dueThrough) as $date) {
                $day = $date->toDateString();
                if (! isset($posted[$row->id][$day])) {
                    $upcoming->push(['id' => $row->id, 'title' => $row->title, 'date' => $day, 'amount_minor' => (int) $row->amount_minor, 'currency' => $accounts[$row->account_id]->currency]);
                }
            }
        }
        $upcoming = $upcoming->sortBy(['date', 'id'])->groupBy('currency')->flatMap(fn ($rows) => $rows->take(20))->sortBy(['date', 'id'])->values();

        $series = $this->monthlySeries($id, $start, $through);

        return [
            'balances' => $accounts->groupBy('currency')->map->sum('balance_minor')->all(),
            'report_month' => $start->format('Y-m'), 'report_through' => $through->toDateString(), 'series' => $series,
            'monthly' => $series[5]['totals'], 'previous' => $series[4]['totals'],
            'accounts' => $accounts->values()->map(fn ($row) => ['id' => $row->id, 'title' => $row->title, 'currency' => $row->currency, 'balance_minor' => $row->balance_minor]),
            'upcoming' => $upcoming,
            'savings' => DB::table('savings_goals')->where('user_id', $id)->groupBy('currency')->selectRaw('currency, sum(saved_minor) AS amount')->pluck('amount', 'currency'),
            'budgets' => $budgets->map(fn ($row) => ['id' => $row->id, 'category' => $row->category, 'currency' => $row->currency, 'amount_minor' => (int) $row->amount_minor, 'spent_minor' => $row->spent_minor, 'status' => $row->status, 'forecast' => $row->forecast]),
            'categories' => $spend->map(fn ($row) => ['currency' => $row->currency, 'category_id' => $row->category_id, 'name' => $categories[$row->category_id] ?? 'Uncategorized', 'amount_minor' => (int) $row->amount_minor]),
        ];
    }

    private function monthlySeries(int $user, Date $month, Date $through, int $months = 6): array
    {
        $start = $month->subMonths($months - 1);
        $rows = DB::table('financial_transactions AS t')->join('financial_accounts AS a', 'a.id', '=', 't.account_id')
            ->where('t.user_id', $user)->whereIn('t.kind', ['income', 'expense'])
            ->whereBetween('t.occurred_on', [$start->toDateString(), $through->toDateString()])
            ->selectRaw("to_char(t.occurred_on, 'YYYY-MM') AS month, a.currency, t.kind, sum(t.amount_minor) AS amount")
            ->groupByRaw('1, 2, 3')->get()->groupBy('month');

        $series = [];
        for ($date = $start; $date <= $month; $date = $date->addMonth()) {
            $key = $date->format('Y-m');
            $totals = [];
            foreach ($rows->get($key, []) as $row) {
                $totals[$row->currency] ??= ['income' => 0, 'expense' => 0];
                $totals[$row->currency][$row->kind] = (int) $row->amount;
            }
            $series[] = ['month' => $key, 'totals' => $totals];
        }

        return $series;
    }

    private function balances(int $user, Date $today): \Illuminate\Support\Collection
    {
        $accounts = DB::table('financial_accounts')->where('user_id', $user)->orderBy('id')->get()->keyBy('id');
        foreach ($accounts as $account) {
            $account->balance_minor = (int) $account->opening_minor;
        }
        $ledger = DB::table('financial_transactions')->where('user_id', $user)->where('occurred_on', '<=', $today->toDateString());
        foreach ($ledger->selectRaw('account_id, destination_id, kind, sum(amount_minor) AS amount')->groupBy('account_id', 'destination_id', 'kind')->get() as $row) {
            $accounts[$row->account_id]->balance_minor += $row->kind === 'income' ? (int) $row->amount : -(int) $row->amount;
            if ($row->kind === 'transfer') {
                $accounts[$row->destination_id]->balance_minor += (int) $row->amount;
            }
        }

        return $accounts;
    }

    public function overview(int $user, Date $today): array
    {
        $accounts = $this->balances($user, $today);
        [$previous, $current] = $this->monthlySeries($user, $today->startOfMonth(), $today, 2);

        return [
            'balances' => $accounts->groupBy('currency')->map->sum('balance_minor')->all(),
            'monthly' => $current['totals'],
            'previous' => $previous['totals'],
        ];
    }

    public function totalsByDay(int $user, Date $start, Date $end): \Illuminate\Support\Collection
    {
        return DB::table('financial_transactions AS t')->join('financial_accounts AS a', 'a.id', '=', 't.account_id')
            ->where('t.user_id', $user)->whereIn('t.kind', ['income', 'expense'])
            ->whereBetween('t.occurred_on', [$start->toDateString(), $end->toDateString()])
            ->selectRaw('t.occurred_on, a.currency, t.kind, sum(t.amount_minor) AS amount')
            ->groupBy('t.occurred_on', 'a.currency', 't.kind')->get()->groupBy('occurred_on');
    }

    public function totals(int $user, Date $start, Date $end): array
    {
        $groups = DB::table('financial_transactions AS t')->join('financial_accounts AS a', 'a.id', '=', 't.account_id')
            ->where('t.user_id', $user)->whereIn('t.kind', ['income', 'expense'])
            ->whereBetween('t.occurred_on', [$start->toDateString(), $end->toDateString()])
            ->selectRaw('a.currency, t.kind, sum(t.amount_minor) AS amount')->groupBy('a.currency', 't.kind')->get();
        $totals = [];
        foreach ($groups as $row) {
            $totals[$row->currency] ??= ['income' => 0, 'expense' => 0];
            $totals[$row->currency][$row->kind] = (int) $row->amount;
        }

        return $totals;
    }

    public function budgetHistory(int $user, Date $from, Date $through): array
    {
        $monthExpression = "CAST(date_trunc('month', t.occurred_on::timestamp) AS date)";
        $months = [$from->startOfMonth()->toDateString(), $through->startOfMonth()->toDateString()];
        $expenses = DB::table('financial_transactions AS t')
            ->join('financial_accounts AS a', 'a.id', '=', 't.account_id')
            ->where('t.user_id', $user)->where('t.kind', 'expense')
            ->whereBetween('t.occurred_on', [$months[0], $through->toDateString()])
            ->selectRaw("a.currency, t.category_id, $monthExpression AS month_on, sum(t.amount_minor) AS spent_minor")
            ->groupByRaw("a.currency, t.category_id, $monthExpression");

        return DB::table('budgets AS b')
            ->join('categories AS c', 'c.id', '=', 'b.category_id')
            ->leftJoinSub($expenses, 'e', fn (JoinClause $join) => $join
                ->on('e.category_id', '=', 'b.category_id')->on('e.currency', '=', 'b.currency')->on('e.month_on', '=', 'b.month_on'))
            ->where('b.user_id', $user)->whereBetween('b.month_on', $months)
            ->orderBy('b.month_on')->orderBy('c.name')
            ->get(['b.id', 'b.month_on', 'b.currency', 'b.amount_minor', 'c.name AS category', 'e.spent_minor'])
            ->map(fn ($budget) => [
                'id' => $budget->id, 'month_on' => $budget->month_on, 'category' => $budget->category,
                'currency' => $budget->currency, 'amount_minor' => (int) $budget->amount_minor,
                'spent_minor' => (int) $budget->spent_minor,
            ])->all();
    }
}
