<?php

namespace App\Providers;

use App\Support\PasswordHasher;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Route;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function boot(): void
    {
        Hash::extend('lifeos', fn () => new PasswordHasher(config('hashing.argon')));
        ResetPassword::createUrlUsing(fn ($user, $token) => rtrim(config('lifeos.frontend_url'), '/').'/reset-password?'.http_build_query(['token' => $token, 'email' => $user->email]));
        RateLimiter::for('account', function (Request $request) {
            $identity = $request->input('email');
            $key = is_string($identity) && strlen($identity) <= 254 ? mb_strtolower(trim($identity)) : '';

            return [Limit::perMinute(15)->by($request->ip()), Limit::perMinute(5)->by($key.'|'.$request->ip())];
        });
        RateLimiter::for('private', fn (Request $request) => Limit::perMinute(240)->by($request->user()->id));
        Route::bind('id', function (string $value): int|string {
            if (! ctype_digit($value)) {
                return $value;
            }
            $id = filter_var(ltrim($value, '0'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
            abort_if($id === false, 404);

            return $id;
        });
    }
}
