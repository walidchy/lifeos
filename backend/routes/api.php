<?php

use App\Http\Controllers\AccountController as Account;
use App\Http\Controllers\FocusController as Focus;
use App\Http\Controllers\PlanningController as Planning;
use App\Http\Controllers\RecordController as Record;
use App\Http\Controllers\WorkspaceController as Workspace;
use App\Support\Resources;
use Illuminate\Http\Middleware\SetCacheHeaders;
use Illuminate\Support\Facades\Route;
use Laravel\Sanctum\Http\Middleware\EnsureFrontendRequestsAreStateful;

Route::prefix('v1')->group(function () {
    Route::middleware(['web', 'throttle:account'])->withoutMiddleware(EnsureFrontendRequestsAreStateful::class)->prefix('auth')->group(function () {
        Route::post('register', [Account::class, 'register']);
        Route::post('login', [Account::class, 'login']);
        Route::post('forgot-password', [Account::class, 'forgot']);
        Route::post('reset-password', [Account::class, 'reset']);
    });

    Route::middleware(['auth:sanctum', 'throttle:private', SetCacheHeaders::using('private;no_store')])->group(function () {
        Route::get('me', [Account::class, 'me']);
        Route::post('auth/logout', [Account::class, 'logout']);
        Route::put('me/preferences', [Account::class, 'preferences']);
        Route::put('me/profile', [Account::class, 'profile']);
        Route::put('me/password', [Account::class, 'password'])->middleware('throttle:account');
        Route::get('me/export', [Account::class, 'export']);
        Route::delete('me', [Account::class, 'destroy'])->middleware('throttle:account');

        Route::get('dashboard', [Workspace::class, 'dashboard']);
        Route::get('focus', [Focus::class, 'index']);
        Route::post('focus/sessions', [Focus::class, 'store']);
        Route::patch('focus/sessions/{id}', [Focus::class, 'update'])->whereNumber('id');
        Route::get('planning/{period}', [Planning::class, 'show'])->whereIn('period', ['day', 'week', 'month', 'year']);
        Route::put('planning/{period}', [Planning::class, 'update'])->whereIn('period', ['day', 'week', 'month', 'year']);
        Route::get('planning/study-objectives', [Planning::class, 'studyObjectives']);
        Route::put('planning/study-objectives', [Planning::class, 'saveStudyObjective']);
        Route::delete('planning/study-objectives/{course}', [Planning::class, 'deleteStudyObjective'])->where('course', '[1-9][0-9]{0,17}');
        Route::get('calendar', [Workspace::class, 'calendar']);
        Route::get('calendar/ics', [Workspace::class, 'calendar'])->name('calendar.export');
        Route::post('calendar/ics', [Workspace::class, 'calendarImport']);
        Route::put('calendar/events/{id}/schedule', [Workspace::class, 'rescheduleEvent'])->where('id', '[1-9][0-9]{0,17}');
        Route::get('finance', [Workspace::class, 'finance']);
        Route::get('finance/csv', [Workspace::class, 'financeExport']);
        Route::post('finance/csv', [Workspace::class, 'financeImport']);
        Route::get('habit-summary', [Workspace::class, 'habits']);
        Route::put('habits/{id}/completion', [Workspace::class, 'completeHabit'])->whereNumber('id');
        Route::get('goal-progress/{id}', [Workspace::class, 'goalProgress'])->whereNumber('id');
        Route::get('grade-summary', [Workspace::class, 'grades']);
        Route::get('analytics', [Workspace::class, 'analytics']);
        Route::get('analytics/csv', [Workspace::class, 'analytics'])->name('analytics.export');
        Route::get('journal/export', [Workspace::class, 'journalExport']);
        Route::get('notes/{id}/markdown', [Workspace::class, 'noteMarkdown'])->where('id', '[1-9][0-9]{0,17}');
        Route::delete('journal/all', [Workspace::class, 'journalDestroy'])->middleware('throttle:account');
        Route::get('search', [Workspace::class, 'search']);
        Route::get('notifications', [Workspace::class, 'notifications']);
        Route::put('notifications/read', [Workspace::class, 'readNotifications']);
        Route::put('notifications/{id}/read', [Workspace::class, 'readNotification'])->whereUuid('id');
        Route::put('notifications/{id}/snooze', [Workspace::class, 'snoozeNotification'])->whereUuid('id');
        Route::post('tasks/bulk', [Record::class, 'bulk']);
        Route::put('tasks/order', [Record::class, 'order']);

        $resources = implode('|', array_keys(Resources::MAP));
        Route::get('{resource}', [Record::class, 'index'])->where('resource', $resources);
        Route::post('{resource}', [Record::class, 'store'])->where('resource', $resources);
        Route::get('{resource}/{id}', [Record::class, 'show'])->where('resource', $resources)->whereNumber('id');
        Route::put('{resource}/{id}', [Record::class, 'update'])->where('resource', $resources)->whereNumber('id');
        Route::delete('{resource}/{id}', [Record::class, 'destroy'])->where('resource', $resources)->whereNumber('id');
    });
});
