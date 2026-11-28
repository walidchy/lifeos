<?php

use App\Services\DispatchScheduledWork;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('lifeos:scheduled-work', fn () => app(DispatchScheduledWork::class)->run())
    ->purpose('Materialize recurring records and send due reminders');

Schedule::command('lifeos:scheduled-work')->everyMinute()->withoutOverlapping(10);
