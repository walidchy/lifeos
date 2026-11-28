<?php

namespace Tests;

use Illuminate\Foundation\Application;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use LogicException;

abstract class TestCase extends BaseTestCase
{
    public function createApplication(): Application
    {
        $app = parent::createApplication();
        $connection = $app->make('db')->connection();
        $database = $connection->getDatabaseName();
        if (! $app->environment('testing') || $connection->getDriverName() !== 'pgsql'
            || ! is_string($database) || ! preg_match('/(?:^|_)test(?:_|$)/i', $database)) {
            throw new LogicException('LifeOS feature tests require APP_ENV=testing and a disposable PostgreSQL database with a test component in its name.');
        }

        return $app;
    }
}
