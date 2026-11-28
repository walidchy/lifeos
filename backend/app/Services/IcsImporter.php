<?php

namespace App\Services;

use App\Models\User;
use Carbon\CarbonImmutable as Date;
use DateTimeZone;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use InvalidArgumentException;

class IcsImporter
{
    private const PROPERTIES = [
        'UID', 'SUMMARY', 'DESCRIPTION', 'DTSTART', 'DTEND', 'DURATION', 'RRULE', 'RDATE', 'EXDATE', 'EXRULE', 'RECURRENCE-ID', 'STATUS',
    ];

    public function __construct(private Records $records) {}

    public function import(User $user, string $content): array
    {
        $zone = $user->preference?->timezone ?? 'UTC';
        $events = $this->parse($content, $zone);

        return DB::transaction(function () use ($events, $user) {
            DB::table('users')->where('id', $user->id)->lockForUpdate()->first();
            $known = $this->records->query('events', $user->id)->whereIn('ics_uid_hash', array_keys($events['records']))
                ->pluck('ics_uid_hash')->flip();
            $count = 0;
            foreach ($events['records'] as $hash => $event) {
                if ($known->has($hash)) {
                    continue;
                }
                $this->records->save('events', $user->id, $event + ['ics_uid_hash' => $hash]);
                $count++;
            }

            return [
                'imported' => $count, 'duplicates' => $events['duplicates'] + count($events['records']) - $count,
                'cancelled' => $events['cancelled'],
            ];
        });
    }

    private function parse(string $content, string $zone): array
    {
        $unfolded = preg_replace('/(?:\r\n|\r|\n)[ \t]/', '', $content);
        $this->require(mb_check_encoding($unfolded, 'UTF-8') && ! preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $unfolded), 'Use a UTF-8 calendar file.');
        $lines = preg_split('/\r\n|\r|\n/', trim($unfolded, "\xEF\xBB\xBF\r\n"));
        $this->require(strtoupper(array_shift($lines) ?? '') === 'BEGIN:VCALENDAR'
            && strtoupper(array_pop($lines) ?? '') === 'END:VCALENDAR', 'Choose a valid iCalendar file.');
        $components = [];
        $version = false;
        $event = [];
        $records = [];
        $count = $duplicates = $cancelled = 0;
        foreach ($lines as $line) {
            if ($line === '') {
                continue;
            }
            $parts = explode(':', $line, 2);
            $this->require(count($parts) === 2, 'Choose a valid iCalendar file.');
            [$head, $value] = $parts;
            [$key, $params] = array_pad(explode(';', $head, 2), 2, '');
            $key = strtoupper($key);
            $parent = end($components);
            if ($key === 'BEGIN') {
                $type = strtoupper($value);
                $this->require(count($components) < 8 && $type !== 'VCALENDAR' && ($type !== 'VEVENT' || ! $parent), 'Choose a valid iCalendar file.');
                $components[] = $type;
            } elseif ($key === 'END') {
                $this->require($parent === strtoupper($value), 'Choose a valid iCalendar file.');
                if (array_pop($components) === 'VEVENT') {
                    $count++;
                    $this->require($count <= 250, 'Import up to 250 events at a time.');
                    $entry = $this->event($event, $zone, $count);
                    if ($entry === null) {
                        $cancelled++;
                    } elseif (isset($records[$entry['uid']])) {
                        $duplicates++;
                    } else {
                        $records[$entry['uid']] = $entry['data'];
                    }
                    $event = [];
                }
            } elseif ($key === 'VERSION' && ! $parent) {
                $this->require(! $version && $value === '2.0', 'Use an iCalendar version 2.0 file.');
                $version = true;
            } elseif ($parent === 'VEVENT' && in_array($key, self::PROPERTIES, true)) {
                $this->require(! isset($event[$key]), 'Calendar event :event has duplicate fields.', $count + 1);
                $event[$key] = [$value, $params];
            }
        }
        $this->require($version && $components === [] && $count > 0, 'Choose a valid iCalendar file containing events.');

        return compact('records', 'duplicates', 'cancelled');
    }

    private function event(array $fields, string $zone, int $number): ?array
    {
        $this->require(! array_intersect(['RDATE', 'EXDATE', 'EXRULE', 'RECURRENCE-ID', 'DURATION'], array_keys($fields)),
            'Calendar event :event uses recurrence exceptions or a duration that LifeOS cannot import.', $number);
        if (strtoupper($fields['STATUS'][0] ?? '') === 'CANCELLED') {
            return null;
        }
        $uid = trim($fields['UID'][0] ?? '');
        $title = trim($this->text($fields['SUMMARY'][0] ?? ''));
        $description = $this->text($fields['DESCRIPTION'][0] ?? '');
        $this->require($uid !== '' && strlen($uid) <= 1024 && $title !== '' && mb_strlen($title) <= 160
            && mb_strlen($description) <= 24000, 'Calendar event :event needs a valid UID and title and must fit the text limits.', $number);
        [$start, $allDay] = $this->time($fields['DTSTART'] ?? ['', ''], $zone, $number);
        $end = null;
        if (isset($fields['DTEND'])) {
            [$end, $endAllDay] = $this->time($fields['DTEND'], $zone, $number);
            $this->require($allDay === $endAllDay && $end > $start, 'Calendar event :event needs an end after its start of the same date type.', $number);
            if ($allDay) {
                $end = $end->subDay();
            }
        }
        $recurrence = null;
        if (isset($fields['RRULE'])) {
            $valid = preg_match('/^FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(?:;INTERVAL=1)?$/iD', $fields['RRULE'][0], $rule)
                || preg_match('/^INTERVAL=1;FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)$/iD', $fields['RRULE'][0], $rule);
            $recurrence = strtolower($rule[1] ?? '');
            $this->require($valid && ($recurrence !== 'monthly' || $start->day <= 28)
                && ($recurrence !== 'yearly' || $start->format('m-d') !== '02-29'),
                'Calendar event :event uses a recurrence that LifeOS cannot import.', $number);
        }

        return ['uid' => hash('sha256', $uid), 'data' => [
            'title' => $title, 'description' => $description !== '' ? $description : null,
            'starts_at' => $start->toIso8601String(), 'ends_at' => $end?->toIso8601String(),
            'all_day' => $allDay, 'timezone' => $start->timezone->getName(), 'recurrence' => $recurrence,
        ]];
    }

    private function time(array $property, string $zone, int $number): array
    {
        [$value, $params] = $property;
        $type = 'DATE-TIME';
        $id = null;
        foreach ($params === '' ? [] : explode(';', $params) as $param) {
            [$key, $data] = array_pad(explode('=', $param, 2), 2, '');
            if (strtoupper($key) === 'TZID') {
                $id = trim($data, '"');
            } elseif (strtoupper($key) === 'VALUE') {
                $type = strtoupper($data);
            }
        }
        $allDay = $type === 'DATE';
        $utc = ! $allDay && str_ends_with($value, 'Z');
        $format = $allDay ? 'Ymd' : ($utc ? 'Ymd\THis\Z' : 'Ymd\THis');
        $valid = $allDay ? preg_match('/^(?!0000)\d{8}$/D', $value) :
            $type === 'DATE-TIME' && preg_match('/^(?!0000)\d{8}T\d{6}Z?$/D', $value);
        $zoneId = $utc ? 'UTC' : ($id ?? $zone);
        $this->require($valid && ($id === null || (! $utc && ! $allDay && in_array($id, DateTimeZone::listIdentifiers(DateTimeZone::ALL_WITH_BC), true))),
            'Calendar event :event has an invalid date, time, or time zone.', $number);
        try {
            $date = Date::createFromFormat('!'.$format, $value, $zoneId);
        } catch (InvalidArgumentException) {
            $date = null;
        }
        $this->require($date && $date->format($format) === $value, 'Calendar event :event has an invalid date, time, or time zone.', $number);

        return [$date, $allDay];
    }

    private function text(string $value): string
    {
        return strtr($value, ['\\\\' => '\\', '\,' => ',', '\;' => ';', '\n' => "\n", '\N' => "\n"]);
    }

    private function require(bool $condition, string $message, ?int $event = null): void
    {
        if (! $condition) {
            throw ValidationException::withMessages(['file' => __($message, ['event' => $event])]);
        }
    }
}
