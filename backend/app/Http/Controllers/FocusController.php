<?php

namespace App\Http\Controllers;

use App\Services\FocusTimer;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class FocusController extends Controller
{
    public function __construct(private FocusTimer $timer) {}

    public function index(Request $request)
    {
        $request->validate(['page' => 'sometimes|integer|min:1']);

        return response()->json(['data' => $this->timer->summary($request->user())])->header('Cache-Control', 'private, no-store');
    }

    public function store(Request $request)
    {
        $user = $request->user();
        $maximum = $request->input('kind') === 'focus' ? 180 : 60;
        $input = $request->validate([
            'kind' => 'required|in:focus,short_break,long_break',
            'minutes' => 'required|integer|min:1|max:'.$maximum,
            'study' => 'prohibited_unless:kind,focus|sometimes|boolean',
            'task_id' => ['prohibited_unless:kind,focus', 'nullable', 'integer', Rule::exists('tasks', 'id')->where('user_id', $user->id)],
            'course_id' => ['prohibited_unless:kind,focus', 'nullable', 'integer', Rule::exists('courses', 'id')->where('user_id', $user->id)],
        ]);

        return response()->json(['data' => $this->timer->start($user, $input)], 201);
    }

    public function update(Request $request, int $id)
    {
        $input = $request->validate(['action' => 'required|in:pause,resume,cancel']);

        return ['data' => $this->timer->change($request->user(), $id, $input['action'])];
    }
}
