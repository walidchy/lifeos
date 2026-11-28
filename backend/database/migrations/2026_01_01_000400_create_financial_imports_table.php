<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('financial_imports', function (Blueprint $table) {
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->char('checksum', 64);
            $table->primary(['user_id', 'checksum']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('financial_imports');
    }
};
