<?php

use App\Models\User;
use App\Notifications\WorkspaceReminder;
use App\Services\Habits;
use App\Services\Records;
use App\Support\Resources;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../vendor/autoload.php';
$app = require __DIR__.'/../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$connection = DB::connection();
if ($connection->getDriverName() !== 'pgsql' || $connection->getDatabaseName() !== 'lifeos_demo') {
    fwrite(STDERR, "Demo data can only be seeded into the PostgreSQL database lifeos_demo.\n");
    exit(1);
}

$password = getenv('LIFEOS_DEMO_PASSWORD');
if ($password === false || strlen($password) < 12) {
    fwrite(STDERR, "Set a temporary LIFEOS_DEMO_PASSWORD of at least 12 characters in your shell.\n");
    exit(1);
}

$email = 'demo@lifeos.example';
if (User::where('email', $email)->exists()) {
    fwrite(STDERR, "The demo account already exists. Its records and password were preserved.\n");
    exit(1);
}

$today = CarbonImmutable::now('Europe/Paris')->startOfDay();
$date = fn (int $offset = 0) => $today->addDays($offset)->toDateString();
$records = $app->make(Records::class);
$checkIns = $app->make(Habits::class);

$connection->transaction(function () use ($records, $checkIns, $email, $password, $today, $date) {
    $user = User::create(['name' => 'Camille Morgan', 'email' => $email, 'password' => $password]);
    $user->preference()->create([
        'language' => 'en', 'timezone' => 'Europe/Paris', 'currency' => 'EUR', 'onboarded' => true,
        'modules' => Resources::MODULES, 'widgets' => Resources::WIDGETS,
    ]);
    $record = fn (string $resource, array $data) => $records->save($resource, $user->id, $data);
    $project = $record('projects', ['title' => 'Launch the portfolio', 'status' => 'active', 'start_on' => $date(-12), 'due_on' => $date(16)]);
    $goal = $record('goals', ['title' => 'Read twelve books', 'horizon' => 'long', 'target' => 12, 'progress' => 8, 'unit' => 'books', 'due_on' => $date(90)]);
    $course = $record('courses', ['title' => 'Interaction design', 'description' => 'Studio and critique']);
    $record('courses', ['title' => 'Database systems', 'description' => 'Data modeling and SQL']);
    $record('exams', ['title' => 'Design systems critique', 'course_id' => $course->id, 'due_on' => $date(4)]);
    $record('grades', ['title' => 'Information architecture', 'course_id' => $course->id, 'score' => 18, 'maximum' => 20]);
    foreach ([
        ['Review the weekly plan', 'completed', 'medium', 0],
        ['Finish the portfolio case study', 'in_progress', 'high', 0],
        ['Send the prototype for feedback', 'todo', 'medium', 0],
        ['Read for the design seminar', 'todo', 'medium', 0],
        ['Prepare tomorrow’s study notes', 'todo', 'low', 1],
    ] as $index => [$title, $status, $priority, $offset]) {
        $record('tasks', ['title' => $title, 'status' => $status, 'priority' => $priority, 'due_on' => $date($offset), 'position' => $index, 'project_id' => in_array($index, [1, 2], true) ? $project->id : null]);
    }
    $record('milestones', ['title' => 'Publish the first case study', 'project_id' => $project->id, 'due_on' => $date(12)]);
    $record('goal-milestones', ['title' => 'Finish the autumn reading list', 'goal_id' => $goal->id, 'due_on' => $date(22)]);
    foreach ([['Design studio', 0, 14], ['Library study block', 1, 10], ['Weekly planning', 3, 16]] as [$title, $offset, $hour]) {
        $start = $today->addDays($offset)->setHour($hour);
        $record('events', ['title' => $title, 'starts_at' => $start->toIso8601String(), 'ends_at' => $start->addHour()->toIso8601String(), 'timezone' => 'Europe/Paris']);
    }
    $account = $record('accounts', ['title' => 'Everyday account', 'kind' => 'bank', 'currency' => 'EUR', 'opening_minor' => 103500]);
    $food = $record('categories', ['name' => 'Groceries', 'module' => 'finance', 'color' => '#28775e']);
    $record('budgets', ['category_id' => $food->id, 'currency' => 'EUR', 'month_on' => $today->startOfMonth()->toDateString(), 'amount_minor' => 26000]);
    $record('savings', ['title' => 'Summer trip', 'currency' => 'EUR', 'target_minor' => 95000, 'saved_minor' => 54250, 'due_on' => $date(130)]);
    foreach ([['Freelance project', 'income', 125000], ['Weekly groceries', 'expense', 6245], ['Market produce', 'expense', 2890], ['Train pass', 'expense', 4540]] as $offset => [$title, $kind, $amount]) {
        $record('transactions', ['title' => $title, 'kind' => $kind, 'amount_minor' => $amount, 'account_id' => $account->id,
            'category_id' => in_array($offset, [1, 2], true) ? $food->id : null,
            'occurred_on' => $date(-min($offset, $today->day - 1))]);
    }
    foreach ([1, 2, 3, 4, 5] as $month) {
        $postedOn = $today->startOfMonth()->subMonths($month)->day(12)->toDateString();
        $record('transactions', ['title' => 'Freelance income', 'kind' => 'income', 'amount_minor' => 85000 + $month * 6700,
            'account_id' => $account->id, 'occurred_on' => $postedOn]);
        $record('transactions', ['title' => 'Monthly household expenses', 'kind' => 'expense', 'amount_minor' => 57000 + $month * 3350,
            'account_id' => $account->id, 'occurred_on' => $postedOn]);
    }
    foreach (['Read for twenty minutes' => [0, 1, 2, 4, 5, 7, 8], 'Walk outdoors' => [1, 2, 3, 5, 6, 9], 'Write a daily reflection' => [0, 4, 7, 10]] as $title => $days) {
        $habit = $record('habits', ['title' => $title, 'kind' => 'boolean', 'start_on' => $date(-12), 'frequency' => 'daily']);
        foreach ($days as $offset) {
            $checkIns->completion($user, $habit->id, $date(-$offset), 1);
        }
    }
    $record('journal', ['title' => 'A slower Saturday', 'entry_on' => $date(), 'mood' => 'good', 'description' => 'Made time for a walk and sketched the next portfolio page.']);
    $record('notes', ['title' => 'Studio critique notes', 'description' => 'Clarify the reading order and make feedback easier to find.', 'course_id' => $course->id]);
    $finished = CarbonImmutable::now('UTC');
    DB::table('focus_sessions')->insert([
        'user_id' => $user->id, 'course_id' => $course->id, 'kind' => 'focus', 'state' => 'completed',
        'study' => true, 'duration_seconds' => 1500, 'finished_at' => $finished,
        'created_at' => $finished->subMinutes(25), 'updated_at' => $finished,
    ]);
    $user->notify(new WorkspaceReminder(['source' => 'projects', 'record_id' => $project->id, 'title' => 'Review your portfolio deadline']));
    DB::table('planner_entries')->insert([
        'user_id' => $user->id, 'period' => 'day', 'starts_on' => $date(),
        'priorities' => json_encode(['Finish the portfolio case study', 'Prepare the studio critique', 'Make time for a walk'], JSON_THROW_ON_ERROR),
        'notes' => 'Keep the morning open for uninterrupted writing.', 'created_at' => now(), 'updated_at' => now(),
    ]);
});

echo "Synthetic records are ready. Sign in using {$email} and your temporary password.\n";
