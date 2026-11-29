<?php

namespace App\Http\Controllers;

use App\Http\Requests\RecordRequest;
use App\Http\Resources\RecordResource;
use App\Services\Records;
use App\Support\Resources;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

class RecordController extends Controller
{
    public function __construct(private Records $records) {}

    public function index(Request $request, string $resource)
    {
        $user = $request->user();
        $query = $this->records->query($resource, $user->id);
        $filters = $request->validate([
            'q' => 'nullable|string|max:120', 'page' => 'sometimes|integer|min:1', 'limit' => 'sometimes|integer|between:1,100',
            'view' => 'sometimes|in:today,upcoming,overdue,all,completed,archived', 'status' => 'nullable|string|max:30',
            'kind' => $resource === 'transactions' ? 'nullable|in:income,expense,transfer' : 'exclude',
            'currency' => $resource === 'transactions' ? 'nullable|in:'.implode(',', Resources::CURRENCIES) : 'exclude',
            'uncategorized' => $resource === 'transactions' ? 'sometimes|boolean' : 'exclude',
            'project_id' => 'nullable|integer', 'goal_id' => 'nullable|integer', 'course_id' => 'nullable|integer',
            'tag_id' => 'nullable|integer', 'category_id' => 'nullable|integer', 'priority' => 'nullable|in:low,medium,high,urgent',
            'entry_on' => 'nullable|date_format:Y-m-d',
            'from' => 'nullable|date_format:Y-m-d', 'to' => 'nullable|date_format:Y-m-d'.($request->filled('from') ? '|after_or_equal:from' : ''),
            'module' => 'nullable|in:'.implode(',', Resources::CATEGORY_MODULES),
            'options' => 'sometimes|boolean', 'exclude' => 'nullable|integer|min:1',
            'upcoming' => 'sometimes|boolean',
            'sort' => 'sometimes|in:'.match ($resource) {
                'budgets' => 'newest,oldest',
                'tasks' => 'newest,oldest,name,due',
                default => 'newest,oldest,name',
            },
            'ids' => ['nullable', 'string', 'max:524', 'regex:/^[1-9][0-9]{0,17}(,[1-9][0-9]{0,17}){0,24}$/D'],
        ]);
        $options = $filters['options'] ?? false;
        if ($options) {
            if (isset($filters['ids'])) {
                $query->whereKey(explode(',', $filters['ids']));
            }
            if (isset($filters['exclude'])) {
                $query->whereKeyNot($filters['exclude']);
            }
        }
        if ($resource === 'categories' && isset($filters['module'])) {
            $query->where('module', $filters['module']);
        }
        if (isset($filters['q']) && $filters['q'] !== '' && $resource !== 'budgets') {
            $columns = match ($resource) {
                'categories', 'tags' => ['name'],
                'journal' => ['title', 'description', 'achievements'],
                'notes' => ['title', 'description'],
                default => ['title'],
            };
            $this->records->matchText($query, $filters['q'], $columns);
        }
        if ($resource === 'tasks') {
            $today = now($user->preference?->timezone ?? 'UTC')->toDateString();
            $view = $filters['view'] ?? 'all';
            $query->whereNull('archived_at', not: $view === 'archived');
            if (in_array($view, ['today', 'upcoming', 'overdue'], true)) {
                $query->whereIn('status', ['todo', 'in_progress'])->where('due_on', ['today' => '=', 'upcoming' => '>', 'overdue' => '<'][$view], $today);
            }
            if ($view === 'completed') {
                $query->where('status', 'completed');
            }
            foreach (['project_id', 'goal_id', 'course_id', 'category_id', 'priority'] as $key) {
                if (isset($filters[$key])) {
                    $query->where($key, $filters[$key]);
                }
            }
            $query->orderBy('position');
        }
        $pivot = Records::TAG_PIVOTS[Resources::MAP[$resource]] ?? null;
        if (isset($filters['tag_id']) && $pivot) {
            [$table, $foreign] = $pivot;
            $query->whereIn('id', DB::table($table)->select($foreign)->where('tag_id', $filters['tag_id']));
        }
        if ($resource === 'notes') {
            foreach (['category_id', 'course_id', 'project_id', 'goal_id'] as $key) {
                if (isset($filters[$key])) {
                    $query->where($key, $filters[$key]);
                }
            }
        }
        if ($resource === 'journal') {
            $query->when(isset($filters['entry_on']), fn ($q) => $q->where('entry_on', $filters['entry_on']))
                ->when(isset($filters['from']), fn ($q) => $q->where('entry_on', '>=', $filters['from']))
                ->when(isset($filters['to']), fn ($q) => $q->where('entry_on', '<=', $filters['to']));
        }
        if ($resource === 'transactions') {
            $query->when(isset($filters['kind']), fn ($q) => $q->where('kind', $filters['kind']))
                ->when(isset($filters['from']), fn ($q) => $q->where('occurred_on', '>=', $filters['from']))
                ->when(isset($filters['to']), fn ($q) => $q->where('occurred_on', '<=', $filters['to']));
            if (! empty($filters['uncategorized'])) {
                $query->whereNull('category_id');
            } elseif (isset($filters['category_id'])) {
                $query->where('category_id', $filters['category_id']);
            }
            if (isset($filters['currency'])) {
                $query->whereIn('account_id', $this->records->query('accounts', $user->id)->where('currency', $filters['currency'])->select('id'));
            }
        }
        foreach (['milestones' => 'project_id', 'goal-milestones' => 'goal_id', 'grades' => 'course_id', 'classes' => 'course_id', 'assignments' => 'course_id', 'exams' => 'course_id', 'study-sessions' => 'course_id'] as $type => $key) {
            if ($resource === $type && isset($filters[$key])) {
                $query->where($key, $filters[$key]);
            }
        }
        if (isset($filters['status']) && in_array($resource, ['tasks', 'projects', 'goals', 'habits'], true)) {
            $query->where('status', $filters['status']);
        }
        if ($resource === 'habits' && isset($filters['goal_id'])) {
            $query->where('goal_id', $filters['goal_id']);
        }
        if (in_array($resource, ['milestones', 'goal-milestones'], true)) {
            $query->orderByRaw('case when due_on is null then 1 else 0 end')->orderBy('due_on');
        }
        if (in_array($resource, ['exams', 'study-sessions'], true) && ! empty($filters['upcoming'])) {
            $query->where('completed', false)->where('due_on', '>=', now($user->preference?->timezone ?? 'UTC')->toDateString())->orderBy('due_on');
        }
        $columns = match ($resource) {
            'categories', 'tags' => ['id', 'name'],
            'accounts', 'savings' => ['id', 'title', 'currency'],
            'budgets' => ['id', 'currency'],
            default => ['id', 'title'],
        };
        $sort = $filters['sort'] ?? null;
        if ($sort !== null) {
            $query->reorder();
        }
        if ($resource === 'notes' && ! $options) {
            $query->orderByDesc('pinned');
        }
        if ($sort === 'name') {
            $nameColumn = in_array($resource, ['categories', 'tags'], true) ? 'name' : 'title';
            $query->orderByRaw('lower('.$nameColumn.' collate pg_catalog.pg_c_utf8)');
        }
        if ($sort === 'due') {
            $query->orderByRaw('due_on asc nulls last, due_time asc nulls last');
        }
        $result = $query->orderBy('id', $sort === 'oldest' ? 'asc' : 'desc')
            ->paginate($filters['limit'] ?? 30, $options ? $columns : ['*']);
        if (! $options) {
            $this->records->relatedMany($result->getCollection());
        }

        return RecordResource::collection($result);
    }

    public function show(Request $request, string $resource, int $id): RecordResource
    {
        $record = $this->records->query($resource, $request->user()->id)->findOrFail($id);
        Gate::authorize('view', $record);

        return new RecordResource($this->records->related($record));
    }

    public function store(RecordRequest $request, string $resource)
    {
        return (new RecordResource($this->records->save($resource, $request->user()->id, $request->validated())))
            ->response()->setStatusCode(201);
    }

    public function update(RecordRequest $request, string $resource, int $id): RecordResource
    {
        return new RecordResource($this->records->save($resource, $request->user()->id, $request->validated(), $id));
    }

    public function destroy(Request $request, string $resource, int $id)
    {
        $record = $this->records->query($resource, $request->user()->id)->findOrFail($id);
        Gate::authorize('delete', $record);
        $this->records->remove($resource, $request->user()->id, $record);

        return response()->noContent();
    }

    public function bulk(Request $request)
    {
        $input = $request->validate([
            'ids' => 'required|array|min:1|max:100', 'ids.*' => 'required|integer|distinct',
            'action' => 'required|in:complete,archive,restore,delete,move',
            'status' => 'required_if:action,move|in:'.implode(',', Resources::TASK_STATUSES),
            'positions' => 'sometimes|array|max:100', 'positions.*' => 'integer|min:0|max:2147483647',
        ]);
        $user = $request->user()->id;
        DB::transaction(function () use ($input, $user) {
            DB::table('users')->where('id', $user)->lockForUpdate()->first();
            $rows = $this->records->query('tasks', $user)->whereKey($input['ids'])->lockForUpdate()->get();
            abort_unless($rows->count() === count($input['ids']), 404);
            foreach ($rows as $row) {
                if ($input['action'] === 'delete') {
                    $row->delete();
                } else {
                    $attributes = match ($input['action']) {
                        'archive' => ['archived_at' => now()],
                        'restore' => ['archived_at' => null],
                        'complete' => ['status' => 'completed', 'completed_at' => $row->completed_at ?? now()],
                        'move' => [
                            'status' => $input['status'], 'completed_at' => $input['status'] === 'completed' ? $row->completed_at ?? now() : $row->completed_at,
                            'position' => $input['positions'][$row->id] ?? $row->position,
                        ],
                    };
                    $row->forceFill($attributes)->save();
                }
                $this->records->log($user, 'tasks', $row, $input['action']);
            }
        });

        return response()->noContent();
    }

    public function order(Request $request)
    {
        $input = $request->validate(['ids' => 'required|array|min:2|max:100', 'ids.*' => 'required|integer|distinct']);
        $user = $request->user()->id;
        $ids = array_map('intval', $input['ids']);
        DB::transaction(function () use ($user, $ids) {
            DB::table('users')->where('id', $user)->lockForUpdate()->first();
            $tasks = $this->records->query('tasks', $user)->whereNull('archived_at')->orderBy('position')->orderByDesc('id')->get(['id', 'position'])->keyBy('id');
            abort_unless($tasks->only($ids)->count() === count($ids), 404);
            $selected = array_fill_keys($ids, true);
            $offset = 0;
            foreach ($tasks->keys() as $position => $id) {
                $newId = isset($selected[$id]) ? $ids[$offset++] : $id;
                if ($tasks[$newId]->position !== $position) {
                    $this->records->query('tasks', $user)->whereKey($newId)->update(['position' => $position]);
                }
            }
        });

        return response()->noContent();
    }
}
