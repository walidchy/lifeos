<?php

namespace App\Support;

use Illuminate\Hashing\Argon2IdHasher;

class PasswordHasher extends Argon2IdHasher
{
    public function check(#[\SensitiveParameter] $value, $hashedValue, array $options = [])
    {
        if (! is_string($value) || ! is_string($hashedValue) || $hashedValue === '') {
            return false;
        }

        return match (password_get_info($hashedValue)['algoName']) {
            'argon2id' => parent::check($value, $hashedValue, $options),
            // At 72 bytes a legacy hash cannot distinguish a full password from a truncated one.
            'bcrypt' => strlen($value) < 72 && ! str_contains($value, "\0") && password_verify($value, $hashedValue),
            default => false,
        };
    }
}
