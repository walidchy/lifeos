<?php

namespace App\Http\Controllers;

use App\Services\Calendar;
use App\Services\Csv;
use App\Services\Finance;
use App\Services\Habits;
use App\Services\IcsImporter;
use App\Services\Overview;
use App\Services\Records;
use App\Support\Resources;
use Carbon\CarbonImmutable as Date;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class WorkspaceController extends Controller
{
    public function __construct(private Records $records, private Overview $overview, private Calendar $calendar, private Finance $finance, private Habits $habits, private Csv $csv) {}

    private function today(Request $request): Date
    {
        return Date::today($request->user()->preference?->timezone ?? 'UTC');
    }

    public function dashboard(Request $request)
    {
        return ['data' => $this->overview->dashboard($request->user(), $this->today($request))];
    }

    public function calendar(Request $request)
    {
        $in = $request->validate([
            'from' => 'required|date_format:Y-m-d', 'to' => 'required|date_format:Y-m-d|after_or_equal:from',
            'q' => 'nullable|string|max:120', 'source' => 'nullable|in:'.implode(',', array_keys(Calendar::MODULE_BY_SOURCE)),
        ]);
        $zone = $this->today($request)->timezone;
        $from = Date::parse($in['from'], $zone);
        $to = Date::parse($in['to'], $zone)->endOfDay();
        abort_if($from->diffInDays($to) > 366, 422, 'Choose a range of at most 366 days.');
        $user = $request->user();
        $sources = $this->calendar->enabledSources($user);
        if (isset($in['source'])) {
            $sources = array_intersect($sources, [$in['source']]);
        }
        $items = $this->calendar->events($user, $from, $to, $sources, $in['q'] ?? null);
        if ($request->routeIs('calendar.export')) {
            return response($this->calendar->ics($items), 200, [
                'Content-Type' => 'text/calendar; charset=UTF-8', 'Content-Disposition' => 'attachment; filename="lifeos.ics"', 'Cache-Control' => 'private, no-store',
            ]);
        }

        return ['data' => $this->calendar->conflicts($items)];
    }

    public function rescheduleEvent(Request $request, int $id)
    {
        $user = $request->user();
        abort_unless(in_array('calendar', $user->preference?->modules ?? Resources::MODULES, true), 403);
        $input = $request->validate([
            'date' => 'required_without:minutes|date_format:Y-m-d',
            'minutes' => 'required_without:date|integer|between:1,10080',
        ]);

        $this->calendar->reschedule($user, $id, $input);

        return response()->noContent();
    }

    public function calendarImport(Request $request, IcsImporter $importer)
    {
        $user = $request->user();
        abort_unless(in_array('calendar', $user->preference?->modules ?? Resources::MODULES, true), 403);
        $file = $request->validate(['file' => 'required|file|max:1024|extensions:ics'])['file'];
        $result = $importer->import($user, $file->get());

        return response()->json(['data' => $result], $result['imported'] > 0 ? 201 : 200);
    }

    public function finance(Request $request)
    {
        $today = $this->today($request);
        return ['data' => $this->finance->summary($request->user(), $today, $this->financeMonth($request, $today))];
    }

    public function financeExport(Request $request)
    {
        $user = $request->user()->id;
        $today = $this->today($request);
        $month = $this->financeMonth($request, $today);
        $transactions = $this->records->query('transactions', $user)->orderBy('occurred_on')->orderBy('id');
        if ($month) {
            $transactions->whereBetween('occurred_on', [$month->toDateString(), min($month->endOfMonth(), $today)->toDateString()]);
        }
        $accounts = $this->records->query('accounts', $user)->pluck('title', 'id');
        $categories = $this->records->query('categories', $user)->where('module', 'finance')->pluck('name', 'id');

        return $this->csv->download('transactions.csv', (function () use ($transactions, $accounts, $categories) {
            yield ['date', 'kind', 'title', 'amount', 'account', 'destination', 'category'];
            foreach ($transactions->cursor() as $row) {
                yield [$row->occurred_on, $row->kind, $row->title, $this->csv->decimal($row->amount_minor), $accounts[$row->account_id], $accounts[$row->destination_id] ?? '', $categories[$row->category_id] ?? ''];
            }
        })());
    }

    private function financeMonth(Request $request, Date $today): ?Date
    {
        $month = $request->validate(['month' => 'nullable|date_format:Y-m|before_or_equal:'.$today->format('Y-m')])['month'] ?? null;

        return $month ? Date::createFromFormat('!Y-m', $month, $today->timezone) : null;
    }

    public function financeImport(Request $request)
    {
        $request->validate(['file' => 'required|file|max:1024']);
        $user = $request->user()->id;
        $path = $request->file('file')->getRealPath();
        $checksum = hash_file('sha256', $path);
        $file = fopen($path, 'rb');
        $expected = ['date', 'kind', 'title', 'amount', 'account', 'destination', 'category'];
        try {
            $header = fgetcsv($file, escape: '');
            if ($header && is_string($header[0])) {
                $header[0] = preg_replace('/^\xEF\xBB\xBF/', '', $header[0]);
            }
            $this->csvGuard($header === $expected, 'Use the transactions export CSV header.');
            $result = DB::transaction(function () use ($file, $checksum, $user, $expected) {
                DB::table('users')->where('id', $user)->lockForUpdate()->first();
                $receipt = ['user_id' => $user, 'checksum' => $checksum];
                if (! DB::table('financial_imports')->insertOrIgnore($receipt)) {
                    return ['imported' => 0, 'duplicate' => true];
                }
                $accounts = $this->records->query('accounts', $user)->get()->groupBy('title');
                $categories = $this->records->query('categories', $user)->where('module', 'finance')->pluck('id', 'name');
                $count = 0;
                for ($line = 2; ($values = fgetcsv($file, escape: '')) !== false; $line++) {
                    if ($values === [null]) {
                        continue;
                    }
                    $this->csvGuard($line <= 1001 && count($values) === count($expected), "Invalid row $line or more than 1,000 rows.");
                    [$date, $kind, $title, $amount, $account, $destination, $category] = $values;
                    [$title, $account, $destination, $category] = array_map(fn ($value) => preg_replace("/^'(?=[\t\r\n]|\s*[=+@-])/", '', $value), [$title, $account, $destination, $category]);
                    $this->csvGuard(preg_match('/^\d{1,11}(?:\.\d{1,2})?$/D', $amount), "Invalid amount on row $line.");
                    $this->csvGuard(($accounts[$account] ?? collect())->count() === 1, "Unknown or ambiguous account on row $line.");
                    $this->csvGuard(! $destination || ($accounts[$destination] ?? collect())->count() === 1, "Unknown or ambiguous destination on row $line.");
                    $this->csvGuard(! $category || isset($categories[$category]), "Unknown category on row $line.");
                    [$major, $minor] = array_pad(explode('.', $amount), 2, '');
                    $input = [
                        'title' => $title, 'amount_minor' => (int) $major * 100 + (int) str_pad($minor, 2, '0'),
                        'kind' => $kind, 'occurred_on' => $date, 'account_id' => $accounts[$account]->first()->id,
                        'destination_id' => $destination ? $accounts[$destination]->first()->id : null,
                        'category_id' => $categories[$category] ?? null,
                    ];
                    try {
                        $this->records->save('transactions', $user, validator($input, Resources::rules('transactions', $user))->validate());
                    } catch (ValidationException $exception) {
                        throw ValidationException::withMessages(['file' => "Row $line. ".$exception->validator->errors()->first()]);
                    }
                    $count++;
                }

                return ['imported' => $count, 'duplicate' => false];
            });
        } finally {
            fclose($file);
        }

        return response()->json(['data' => $result], $result['duplicate'] ? 200 : 201);
    }

    private function csvGuard(bool $condition, string $message): void
    {
        if (! $condition) {
            throw ValidationException::withMessages(['file' => $message]);
        }
    }

    public function habits(Request $request)
    {
        $filters = $request->validate(['status' => 'nullable|in:active,paused,archived', 'q' => 'nullable|string|max:120']);
        $data = $this->records->query('habits', $request->user()->id)
            ->when(isset($filters['status']), fn ($q) => $q->where('status', $filters['status']))
            ->when(! empty($filters['q']), fn ($q) => $q->whereRaw('lower(title) like ?', ['%'.mb_strtolower($filters['q']).'%']))
            ->orderByDesc('id')->paginate(30);
        $data->setCollection($this->habits->summaries($request->user(), $data->getCollection()));

        return $data;
    }

    public function completeHabit(Request $request, int $id)
    {
        $input = $request->validate(['date' => 'required|date_format:Y-m-d', 'value' => 'present|nullable|numeric|between:0.01,9999999999']);

        return ['data' => $this->habits->completion($request->user(), $id, $input['date'], $input['value'] === null ? null : (float) $input['value'])];
    }

    public function grades(Request $request)
    {
        return ['data' => $this->overview->grades($request->user())];
    }

    public function goalProgress(Request $request, int $id)
    {
        $user = $request->user();
        $this->records->query('goals', $user->id)->findOrFail($id);
        $input = $request->validate([
            'period' => 'sometimes|in:week,month,year',
            'page' => 'sometimes|integer|min:1',
        ]);
        $history = DB::table('goal_progress')->where('user_id', $user->id)->where('goal_id', $id);

        if (isset($input['period'])) {
            $today = $this->today($request);
            $days = ['week' => 7, 'month' => 30, 'year' => 365][$input['period']];
            $history->where('created_at', '>=', $today->subDays($days - 1)->utc())
                ->where('created_at', '<', $today->addDay()->utc());
        }

        return $history->latest('created_at')->latest('id')->paginate(30, ['id', 'value', 'created_at'])
            ->withQueryString()
            ->through(function ($entry) {
                $entry->created_at = Date::parse($entry->created_at, 'UTC')->toIso8601String();

                return $entry;
            });
    }

    public function analytics(Request $request)
    {
        $input = $request->validate([
            'period' => 'sometimes|in:week,month,year', 'date' => 'sometimes|date_format:Y-m-d',
            'section' => 'sometimes|in:all,productivity,finance,budgets',
        ]);
        $today = $this->today($request);
        $date = isset($input['date']) ? Date::parse($input['date'], $today->timezone) : $today;
        $report = $this->overview->report($request->user(), $date, $input['period'] ?? 'month');
        if ($request->routeIs('analytics.export')) {
            return $this->csv->download('lifeos-analytics.csv', $this->overview->reportRows($report, $input['section'] ?? 'all'));
        }

        return ['data' => $report];
    }

    public function journalExport(Request $request)
    {
        return response()->json($this->records->relatedMany($this->records->query('journal', $request->user()->id)->orderBy('entry_on')->get()))
            ->header('Content-Disposition', 'attachment; filename="journal.json"')->header('Cache-Control', 'private, no-store');
    }

    public function noteMarkdown(Request $request, int $id)
    {
        $note = $this->records->query('notes', $request->user()->id)->findOrFail($id);

        return response('# '.$note->title."\n\n".($note->description ?? '')."\n", 200, [
            'Content-Type' => 'text/markdown; charset=UTF-8',
            'Content-Disposition' => 'attachment; filename="lifeos-note-'.$id.'.md"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    public function journalDestroy(Request $request)
    {
        $request->validate(['password' => 'required|current_password:web']);
        $this->records->query('journal', $request->user()->id)->delete();

        return response()->noContent();
    }

    public function search(Request $request)
    {
        $input = $request->validate(['q' => 'required|string|min:2|max:120']);
        $user = $request->user();
        $modules = $user->preference?->modules ?? Resources::MODULES;
        $data = [];
        $sources = [
            'tasks' => 'tasks', 'events' => 'calendar', 'projects' => 'projects', 'milestones' => 'projects',
            'transactions' => 'finance', 'accounts' => 'finance', 'subscriptions' => 'finance', 'savings' => 'finance',
            'habits' => 'habits', 'courses' => 'education', 'exams' => 'education', 'assignments' => 'education',
            'goals' => 'goals', 'goal-milestones' => 'goals', 'journal' => 'journal', 'notes' => null,
        ];
        foreach ($sources as $resource => $module) {
            if ($module === null || in_array($module, $modules, true)) {
                $columns = in_array($resource, ['notes', 'journal'], true) ? ['title', 'description'] : ['title'];
                $data[$resource] = $this->records->matchText($this->records->query($resource, $user->id), $input['q'], $columns)
                    ->latest('updated_at')->latest('id')->limit(5)->get(['id', 'title']);
            }
        }

        return ['data' => $data];
    }

    public function notifications(Request $request)
    {
        $input = $request->validate(['view' => 'nullable|in:inbox,snoozed']);
        $user = $request->user();
        $query = ($input['view'] ?? 'inbox') === 'snoozed'
            ? $user->notifications()->where('snoozed_until', '>', now())->reorder('snoozed_until')
            : $user->inboxNotifications();

        return $query->orderBy('id')->paginate(25)->through(function ($notification) {
            $data = $notification->toArray();
            $data['snoozed_until'] = $notification->snoozed_until ? Date::parse($notification->snoozed_until, 'UTC')->toISOString() : null;

            return $data;
        });
    }

    public function readNotification(Request $request, string $id)
    {
        $request->user()->inboxNotifications()->findOrFail($id)->markAsRead();

        return response()->noContent();
    }

    public function readNotifications(Request $request)
    {
        $request->user()->inboxNotifications()->whereNull('read_at')->update(['read_at' => now()]);

        return response()->noContent();
    }

    public function snoozeNotification(Request $request, string $id)
    {
        $input = $request->validate(['duration' => 'required|in:hour,day,week,clear']);
        $user = $request->user();
        $notice = $user->notifications()->findOrFail($id);
        $local = Date::now($user->preference?->timezone ?? 'UTC');
        $until = match ($input['duration']) {
            'hour' => $local->utc()->addHour(),
            'day' => $local->addDay(),
            'week' => $local->addWeek(),
            'clear' => null,
        };
        $notice->snoozed_until = $until?->utc();
        if ($until !== null) {
            $notice->read_at = null;
        }
        $notice->save();

        return response()->noContent();
    }
}
