<?php

return [
    'driver' => 'lifeos',
    'argon' => [
        'memory' => (int) env('ARGON_MEMORY', 19456),
        'time' => (int) env('ARGON_TIME', 2),
        'threads' => (int) env('ARGON_THREADS', 1),
        'verify' => true,
    ],
    'rehash_on_login' => true,
];
