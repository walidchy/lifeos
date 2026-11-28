<?php

namespace App\Policies;

use App\Models\PersonalRecord;
use App\Models\User;

class PersonalRecordPolicy
{
    public function view(User $user, PersonalRecord $record): bool
    {
        return $user->id === (int) $record->user_id;
    }

    public function update(User $user, PersonalRecord $record): bool
    {
        return $this->view($user, $record);
    }

    public function delete(User $user, PersonalRecord $record): bool
    {
        return $this->view($user, $record);
    }
}
