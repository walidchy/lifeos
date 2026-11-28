<?php

namespace App\Services;

class Csv
{
    public function download(string $name, iterable $rows)
    {
        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            foreach ($rows as $row) {
                $cells = array_map(function ($value) {
                    if (is_string($value) && preg_match('/^(?:[\t\r\n]|\s*[=+@-])/', $value)) {
                        return "'".$value;
                    }

                    return $value;
                }, (array) $row);
                fputcsv($out, $cells, escape: '');
            }
            fclose($out);
        }, $name, ['Content-Type' => 'text/csv; charset=UTF-8', 'Cache-Control' => 'private, no-store']);
    }

    public function decimal(int $value): string
    {
        return intdiv($value, 100).'.'.str_pad((string) ($value % 100), 2, '0', STR_PAD_LEFT);
    }
}
