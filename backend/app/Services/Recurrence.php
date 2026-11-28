<?php

namespace App\Services;

use Carbon\CarbonImmutable as Date;
use Generator;

final class Recurrence
{
    public static function between(Date $anchor, ?string $rule, Date $from, Date $to): Generator
    {
        $from = $from->setTimezone($anchor->timezone);
        $to = $to->setTimezone($anchor->timezone);
        $start = $anchor->startOfDay();
        $distance = $from > $anchor ? (int) $start->diffInDays($from->startOfDay()) : 0;
        $months = max(0, ($from->year - $anchor->year) * 12 + $from->month - $anchor->month);
        $index = match ($rule) {
            'daily' => $distance,
            'weekly' => intdiv($distance, 7),
            'monthly' => $months,
            'yearly' => intdiv($months, 12),
            default => 0,
        };

        do {
            $date = match ($rule) {
                'daily' => $anchor->addDays($index),
                'weekly' => $anchor->addWeeks($index),
                'monthly' => $anchor->addMonthsNoOverflow($index),
                'yearly' => $anchor->addYearsNoOverflow($index),
                default => $anchor,
            };
            if ($date > $to) {
                break;
            }
            if ($date >= $from) {
                yield $date;
            }
            $index++;
        } while ($rule);
    }

    public static function habit(Date $date, Date $start, string $frequency, array $weekdays): bool
    {
        return $date->toDateString() >= $start->toDateString() && match ($frequency) {
            'weekly' => $date->dayOfWeekIso === $start->dayOfWeekIso,
            'custom' => in_array($date->dayOfWeekIso, array_map('intval', $weekdays), true),
            default => true,
        };
    }
}
