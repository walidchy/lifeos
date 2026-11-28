<?php

use App\Jobs\SendReminderEmail;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        foreach (['jobs', 'failed_jobs'] as $table) {
            DB::table($table)->select(['id', 'payload'])->chunkById(100, function ($rows) use ($table) {
                $legacy = $rows->filter(function ($row) {
                    $data = json_decode($row->payload, true)['data'] ?? [];

                    return ($data['commandName'] ?? null) === SendReminderEmail::class
                        && str_starts_with($data['command'] ?? '', 'O:');
                });
                DB::table($table)->whereIn('id', $legacy->pluck('id'))->delete();
            });
        }
    }

    public function down(): void
    {
        // Purged reminder payloads are intentionally unrecoverable.
    }
};
