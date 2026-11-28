<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

class PersonalRecord extends Model
{
    protected $guarded = ['*'];

    protected $hidden = ['user_id', 'ics_uid_hash', 'charges_resume_on'];

    protected function casts(): array
    {
        return [
            'links' => 'array', 'weekdays' => 'array', 'active' => 'boolean', 'completed' => 'boolean', 'all_day' => 'boolean',
        ];
    }

    public static function owned(string $table, int $user): Builder
    {
        return (new self)->setTable($table)->newQuery()->where('user_id', $user);
    }
}
