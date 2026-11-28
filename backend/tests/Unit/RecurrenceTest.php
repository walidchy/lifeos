<?php

namespace Tests\Unit;

use App\Services\Recurrence;
use Carbon\CarbonImmutable as Date;
use PHPUnit\Framework\TestCase;

class RecurrenceTest extends TestCase
{
    public function test_month_end_is_anchored_to_original_day(): void
    {
        $dates = Recurrence::between(Date::parse('2026-01-31'), 'monthly', Date::parse('2026-02-01'), Date::parse('2026-04-30'));
        $this->assertSame(['2026-02-28', '2026-03-31', '2026-04-30'], array_map(fn (Date $date) => $date->toDateString(), iterator_to_array($dates)));
    }
}
