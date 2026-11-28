<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('knowledge_notes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title', 160);
            $table->text('description')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'id']);
            foreach (['categories' => 'category_id', 'courses' => 'course_id', 'projects' => 'project_id', 'goals' => 'goal_id'] as $target => $column) {
                $table->foreignId($column)->nullable()->constrained($target)->nullOnDelete();
                $table->foreign(['user_id', $column])->references(['user_id', 'id'])->on($target)->deferrable()->initiallyImmediate(false);
                $table->index([$column, 'user_id']);
            }
        });
        Schema::table('tags', fn (Blueprint $table) => $table->unique(['user_id', 'id'], 'tags_note_owner_unique'));
        Schema::create('knowledge_note_tag', function (Blueprint $table) {
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('knowledge_note_id');
            $table->unsignedBigInteger('tag_id');
            $table->primary(['knowledge_note_id', 'tag_id']);
            $table->index(['tag_id', 'user_id']);
            $table->foreign(['user_id', 'knowledge_note_id'])->references(['user_id', 'id'])->on('knowledge_notes')->cascadeOnDelete();
            $table->foreign(['user_id', 'tag_id'])->references(['user_id', 'id'])->on('tags')->cascadeOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('knowledge_note_tag');
        Schema::dropIfExists('knowledge_notes');
        Schema::table('tags', fn (Blueprint $table) => $table->dropUnique('tags_note_owner_unique'));
    }
};
