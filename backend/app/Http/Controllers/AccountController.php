<?php

namespace App\Http\Controllers;

use App\Models\User;
use App\Services\Records;
use App\Support\Resources;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password as PasswordRule;
use Illuminate\Validation\ValidationException;

class AccountController extends Controller
{
    public function register(Request $request)
    {
        if (is_string($request->input('email'))) {
            $request->merge(['email' => mb_strtolower(trim($request->input('email')))]);
        }
        $input = $request->validate([
            'name' => 'required|string|max:80', 'email' => 'required|email|max:254|unique:users',
            'password' => ['required', 'string', 'max:128', PasswordRule::min(10)],
        ]);
        $user = DB::transaction(function () use ($input) {
            $user = User::create($input);
            $user->preference()->create(['modules' => Resources::MODULES, 'widgets' => Resources::WIDGETS, 'language' => app()->getLocale()]);
            foreach (['Food', 'Transportation', 'Education', 'Housing', 'Entertainment', 'Shopping', 'Health', 'Software subscriptions', 'Other'] as $name) {
                DB::table('categories')->insert(['user_id' => $user->id, 'module' => 'finance', 'name' => __($name), 'created_at' => now(), 'updated_at' => now()]);
            }

            return $user;
        });
        Auth::guard('web')->login($user);
        $request->session()->regenerate(true);

        return response()->json(['data' => $user->load('preference')], 201);
    }

    public function login(Request $request)
    {
        $input = $request->validate(['email' => 'required|email|max:254', 'password' => 'required|string|max:128']);
        $input['email'] = mb_strtolower($input['email']);
        $guard = Auth::guard('web');
        if (! $guard->attempt($input)) {
            throw ValidationException::withMessages(['email' => __('The email or password is incorrect.')]);
        }
        $request->session()->regenerate(true);

        return ['data' => $guard->user()->load('preference')];
    }

    public function me(Request $request)
    {
        return ['data' => $request->user()->load('preference')];
    }

    public function logout(Request $request)
    {
        Auth::guard('web')->logout();
        if ($request->hasSession()) {
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->noContent();
    }

    public function preferences(Request $request)
    {
        $input = $request->validate([
            'preferred_name' => 'nullable|string|max:80', 'language' => 'sometimes|in:en,fr', 'timezone' => 'sometimes|timezone',
            'currency' => 'sometimes|in:'.implode(',', Resources::CURRENCIES), 'intentions' => 'nullable|string|max:4000',
            'modules' => 'sometimes|array|max:9', 'modules.*' => ['distinct', Rule::in(Resources::MODULES)],
            'widgets' => 'sometimes|array|max:8', 'widgets.*' => ['distinct', Rule::in(Resources::WIDGETS)],
            'widget_sizes' => 'sometimes|array:'.implode(',', Resources::WIDGETS), 'widget_sizes.*' => 'in:wide',
            'focus_goal_minutes' => 'nullable|integer|between:1,720',
            'quiet_start' => 'nullable|required_with:quiet_end|date_format:H:i', 'quiet_end' => 'nullable|required_with:quiet_start|date_format:H:i',
            'grading_scale' => 'sometimes|numeric|between:1,1000', 'onboarded' => 'sometimes|boolean',
            'reminders_enabled' => 'sometimes|boolean', 'email_notifications' => 'sometimes|boolean',
        ]);
        $request->user()->preference()->updateOrCreate([], $input);

        return $this->me($request);
    }

    public function profile(Request $request)
    {
        $user = $request->user();
        $input = $request->validate(['name' => 'required|string|max:80', 'email' => ['required', 'email', 'max:254']]);
        $input['email'] = mb_strtolower($input['email']);
        validator($input, ['email' => Rule::unique('users')->ignore($user->id)])->validate();
        $changedEmail = $user->email !== $input['email'];
        if ($changedEmail) {
            $request->validate(['current_password' => 'required|current_password:web']);
            $input['email_verified_at'] = null;
        }
        DB::transaction(function () use ($user, $input, $changedEmail) {
            if ($changedEmail) {
                DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            }
            $user->forceFill($input)->save();
        });

        return $this->me($request);
    }

    public function password(Request $request)
    {
        abort_unless($request->hasSession(), 403);
        $input = $request->validate([
            'current_password' => 'required|current_password:web',
            'password' => ['required', 'string', 'max:128', 'confirmed', PasswordRule::min(10)],
        ]);
        $user = $request->user();
        DB::transaction(function () use ($user, $input) {
            $user->forceFill(['password' => $input['password'], 'remember_token' => Str::random(60)])->save();
            DB::table('sessions')->where('user_id', $user->id)->delete();
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            $user->tokens()->delete();
        });
        $request->session()->regenerate(true);

        return response()->noContent();
    }

    public function forgot(Request $request)
    {
        abort_unless(config('lifeos.mail_enabled'), 503, __('Password reset email has not been configured.'));
        $input = $request->validate(['email' => 'required|email|max:254']);
        Password::sendResetLink(['email' => mb_strtolower($input['email'])]);

        return response()->noContent();
    }

    public function reset(Request $request)
    {
        abort_unless(config('lifeos.mail_enabled'), 503, __('Password reset email has not been configured.'));
        $input = $request->validate([
            'email' => 'required|email', 'token' => 'required|string',
            'password' => ['required', 'confirmed', 'string', 'max:128', PasswordRule::min(10)],
        ]);
        $input['email'] = mb_strtolower($input['email']);
        $status = DB::transaction(function () use ($input) {
            DB::table('users')->where('email', $input['email'])->lockForUpdate()->first();

            return Password::reset($input, function (User $user, string $password) {
                $user->forceFill(['password' => $password, 'remember_token' => Str::random(60)])->save();
                DB::table('sessions')->where('user_id', $user->id)->delete();
                $user->tokens()->delete();
                event(new PasswordReset($user));
            });
        });
        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages(['email' => __($status)]);
        }

        return response()->noContent();
    }

    public function export(Request $request, Records $records)
    {
        $user = $request->user();
        $data = [];
        foreach (Resources::MAP as $resource => $table) {
            $data[$resource] = $records->relatedMany($records->query($resource, $user->id)->get());
        }
        foreach (['habit_completions', 'goal_progress', 'activity_logs', 'reminders', 'recurrence_occurrences', 'focus_sessions', 'planner_entries', 'study_objectives'] as $table) {
            $data[$table] = DB::table($table)->where('user_id', $user->id)->get();
        }
        $data['account'] = $user->load('preference');
        $data['notifications'] = $user->notifications()->get();

        return response()->json($data)->header('Content-Disposition', 'attachment; filename="lifeos-export.json"')->header('Cache-Control', 'private, no-store');
    }

    public function destroy(Request $request)
    {
        $request->validate(['password' => 'required|current_password:web']);
        $user = $request->user();
        DB::transaction(function () use ($user) {
            DB::table('users')->where('id', $user->id)->lockForUpdate()->first();
            $user->notifications()->delete();
            $user->tokens()->delete();
            DB::table('sessions')->where('user_id', $user->id)->delete();
            DB::table('password_reset_tokens')->where('email', $user->email)->delete();
            $user->delete();
        });

        return $this->logout($request);
    }
}
