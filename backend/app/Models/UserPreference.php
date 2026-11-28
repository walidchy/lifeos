<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class UserPreference extends Model
{
    protected $guarded = ['id', 'user_id'];

    protected $hidden = ['id', 'user_id', 'created_at', 'updated_at'];

    protected function casts(): array
    {
        return [
            'modules' => 'array', 'widgets' => 'array', 'onboarded' => 'boolean',
            'reminders_enabled' => 'boolean', 'email_notifications' => 'boolean',
        ];
    }
}
