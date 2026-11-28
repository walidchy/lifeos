<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('recurrence_occurrences', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('source', 25);
            $table->unsignedBigInteger('source_id');
            $table->date('occurrence_on');
            $table->unique(['user_id', 'source', 'source_id', 'occurrence_on'], 'recurrence_occurrence_source_date_unique');
        });

        DB::table('recurrence_occurrences')->insertUsing(
            ['user_id', 'source', 'source_id', 'occurrence_on'],
            DB::table('tasks')->whereNotNull('series_id')->selectRaw("user_id, 'tasks', series_id, occurrence_on")
        );
        DB::table('recurrence_occurrences')->insertUsing(
            ['user_id', 'source', 'source_id', 'occurrence_on'],
            DB::table('financial_transactions')->whereNotNull('recurring_expense_id')->selectRaw("user_id, 'subscriptions', recurring_expense_id, occurred_on")
        );
    }

    public function down(): void
    {
        Schema::dropIfExists('recurrence_occurrences');
    }
};
