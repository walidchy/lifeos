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

$zone = getenv('LIFEOS_DEMO_TIMEZONE') ?: 'Africa/Casablanca';
$today = CarbonImmutable::now($zone)->startOfDay();
$date = fn (int $offset = 0) => $today->addDays($offset)->toDateString();
$records = $app->make(Records::class);
$checkIns = $app->make(Habits::class);
// The same numbers on every run, so two demo workspaces show the same life.
mt_srand(20261);

$connection->transaction(function () use ($records, $checkIns, $email, $password, $today, $date, $zone) {
    $user = User::create(['name' => 'Walid', 'email' => $email, 'password' => $password]);
    $user->preference()->create([
        'language' => 'en', 'timezone' => $zone, 'currency' => 'MAD', 'onboarded' => true, 'focus_goal_minutes' => 90,
        'modules' => Resources::MODULES, 'widgets' => Resources::WIDGETS,
    ]);
    $record = fn (string $resource, array $data) => $records->save($resource, $user->id, $data);
    $many = fn (string $resource, array $rows) => array_map(fn (array $row) => $record($resource, $row), $rows);

    // Study: one semester with its timetable, deadlines and results.
    $year = $record('academic-years', ['title' => 'Professional licence', 'start_on' => $date(-105), 'due_on' => $date(190)]);
    $semester = $record('semesters', ['title' => 'Semester 5', 'academic_year_id' => $year->id, 'start_on' => $date(-105), 'due_on' => $date(40)]);
    $professors = $many('professors', [
        ['title' => 'Nadia Benali', 'email' => 'nadia.benali@campus.example'],
        ['title' => 'Youssef Amrani', 'email' => 'youssef.amrani@campus.example'],
    ]);
    [$web, $data, $design, $mobile, $speaking] = array_map(fn (array $row) => $record('courses', [
        'title' => $row[0], 'description' => $row[1], 'weight' => $row[2],
        'semester_id' => $semester->id, 'professor_id' => $professors[$row[3]]->id,
    ]), [
        ['Web architecture', 'APIs, sessions and deployment', 4, 1], ['Database systems', 'Data modeling, SQL and transactions', 4, 1],
        ['Interaction design', 'Studio and critique', 3, 0], ['Mobile development', 'Offline screens and sensors', 3, 0],
        ['Technical communication', 'Writing and presenting', 2, 0],
    ]);
    foreach ([[1, $web, '08:30', '10:15', 'Room B12'], [1, $design, '14:00', '15:45', 'Studio 2'], [2, $data, '10:30', '12:15', 'Lab 3'], [3, $mobile, '08:30', '10:15', 'Lab 1'],
        [3, $web, '10:30', '12:15', 'Room B12'], [4, $speaking, '09:00', '10:30', 'Room A4'], [4, $data, '14:00', '15:45', 'Lab 3'], [5, $design, '10:30', '12:15', 'Studio 2']] as [$weekday, $course, $from, $until, $room]) {
        $record('classes', ['title' => $course->title, 'course_id' => $course->id, 'weekday' => $weekday, 'starts_time' => $from, 'ends_time' => $until, 'location' => $room]);
    }
    foreach ([[$web, 'Session security report', 16.5], [$web, 'REST API project', 17], [$data, 'Normal forms test', 14.5], [$data, 'Query plans lab', 16], [$design, 'Information architecture', 18],
        [$design, 'Paper prototype', 16.5], [$mobile, 'Offline list app', 15.5], [$speaking, 'Project pitch', 15]] as [$course, $title, $score]) {
        $record('grades', ['title' => $title, 'course_id' => $course->id, 'score' => $score, 'maximum' => 20]);
    }
    [$critique] = $many('exams', [
        ['title' => 'Design systems critique', 'course_id' => $design->id, 'due_on' => $date(4), 'due_time' => '10:00'],
        ['title' => 'Transactions and locks', 'course_id' => $data->id, 'due_on' => $date(9), 'due_time' => '14:00'],
        ['title' => 'Web architecture final', 'course_id' => $web->id, 'due_on' => $date(17), 'due_time' => '09:00'],
    ]);
    $many('assignments', [
        ['title' => 'Index a slow query', 'course_id' => $data->id, 'due_on' => $date(2)],
        ['title' => 'Prototype review notes', 'course_id' => $design->id, 'due_on' => $date(3)],
        ['title' => 'Offline sync write-up', 'course_id' => $mobile->id, 'due_on' => $date(6)],
        ['title' => 'Cookie flags checklist', 'course_id' => $web->id, 'due_on' => $date(-5), 'completed' => true],
    ]);
    foreach (range(-27, 0) as $offset) {
        $day = $today->addDays($offset);
        if ($day->isSunday() || mt_rand(0, 9) < 3) {
            continue;
        }
        $course = [$web, $data, $design, $mobile][mt_rand(0, 3)];
        $record('study-sessions', ['title' => ['Revision', 'Reading', 'Practice', 'Exercises'][mt_rand(0, 3)].' · '.$course->title, 'course_id' => $course->id, 'due_on' => $day->toDateString(), 'minutes' => [45, 60, 75, 90, 120][mt_rand(0, 4)], 'completed' => true]);
    }
    $many('study-sessions', [
        ['title' => 'Practice joins', 'course_id' => $data->id, 'due_on' => $date(1), 'minutes' => 60],
        ['title' => 'Read about cache headers', 'course_id' => $web->id, 'due_on' => $date(2), 'minutes' => 45],
    ]);

    // Projects, their milestones and the tasks around them.
    $labels = array_map(fn (array $row) => $record('categories', ['name' => $row[0], 'module' => 'tasks', 'color' => $row[1]]), [['Studies', '#75489c'], ['Work', '#2f72b4'], ['Home', '#25795a']]);
    $portfolio = $record('projects', ['title' => 'Launch the portfolio', 'description' => 'Case studies, a new home page and a clean repository for each project.', 'status' => 'active', 'priority' => 'high', 'start_on' => $date(-24), 'due_on' => $date(12)]);
    $app = $record('projects', ['title' => 'Final year project', 'description' => 'A shared shop platform with roles, orders and invoices.', 'status' => 'active', 'priority' => 'high', 'start_on' => $date(-60), 'due_on' => $date(95)]);
    $trip = $record('projects', ['title' => 'Atlas weekend', 'description' => 'Two days of walking near Imlil with four friends.', 'status' => 'active', 'priority' => 'medium', 'start_on' => $date(-6), 'due_on' => $date(24)]);
    $record('projects', ['title' => 'Learn to repair a bicycle', 'status' => 'planned', 'priority' => 'low', 'due_on' => $date(70)]);
    foreach ([[$portfolio, 'Write the case studies', -4, true], [$portfolio, 'Record the demo clips', 3, false], [$portfolio, 'Publish the new home page', 12, false], [$app, 'Agree on the data model', -30, true], [$app, 'Orders work from cart to invoice', -2, true], [$app, 'First test with a shop owner', 21, false], [$trip, 'Book the guest house', 5, false]] as [$project, $title, $offset, $done]) {
        $record('milestones', ['title' => $title, 'project_id' => $project->id, 'due_on' => $date($offset), 'completed' => $done]);
    }
    foreach ([
        ['Review the weekly plan', 'completed', 'medium', 0, null, null], ['Finish the portfolio case study', 'in_progress', 'high', 0, $portfolio, 1], ['Send the prototype for feedback', 'completed', 'medium', 0, $app, 1],
        ['Read for the design seminar', 'todo', 'medium', 0, null, 0], ['Call the guest house in Imlil', 'todo', 'low', 0, $trip, 2], ['Index the orders table', 'in_progress', 'high', 1, $app, 0],
        ['Prepare tomorrow’s study notes', 'todo', 'low', 1, null, 0], ['Collect alt texts for the screenshots', 'todo', 'medium', 2, $portfolio, 1], ['Write the test plan', 'todo', 'high', 3, $app, 1],
        ['Buy walking socks', 'todo', 'low', 4, $trip, 2], ['Ask Nadia for critique dates', 'todo', 'medium', 5, null, 0], ['Compress the demo clips', 'todo', 'medium', 6, $portfolio, 1],
        ['Draw the invoice layout', 'completed', 'medium', -1, $app, 1], ['Fix the mobile menu', 'completed', 'high', -2, $portfolio, 1], ['Return the library books', 'completed', 'low', -3, null, 2],
        ['Sketch the order states', 'completed', 'medium', -4, $app, 1], ['Clean the repository', 'completed', 'medium', -6, $portfolio, 1],
    ] as $index => [$title, $status, $priority, $offset, $project, $label]) {
        $record('tasks', ['title' => $title, 'status' => $status, 'priority' => $priority, 'due_on' => $date($offset), 'position' => $index, 'project_id' => $project?->id, 'category_id' => $label === null ? null : $labels[$label]->id]);
    }

    // The calendar of this week and the next.
    foreach ([['Stand-up with Salma', 0, '09:15', 30], ['Design studio', 0, '11:00', 105], ['Lunch at the medina', 0, '13:15', 60], ['Project review', 0, '16:00', 60], ['Climbing', 0, '18:30', 90],
        ['Library study block', 1, '10:00', 120], ['Dentist', 1, '15:30', 45], ['Dinner with family', 2, '20:00', 120], ['Weekly planning', 3, '17:00', 45], ['Demo rehearsal', 5, '14:00', 60],
        ['Shop owner interview', 7, '11:00', 60], ['Football', 8, '19:00', 90], ['Atlas weekend', 23, '07:00', 600]] as [$title, $offset, $hour, $minutes]) {
        $start = $today->addDays($offset)->setTimeFromTimeString($hour);
        $record('events', ['title' => $title, 'starts_at' => $start->toIso8601String(), 'ends_at' => $start->addMinutes($minutes)->toIso8601String(), 'timezone' => $zone]);
    }

    // Money: two accounts, six months of entries, budgets and savings.
    $bank = $record('accounts', ['title' => 'Everyday account', 'kind' => 'bank', 'currency' => 'MAD', 'opening_minor' => 420000]);
    $cash = $record('accounts', ['title' => 'Cash', 'kind' => 'cash', 'currency' => 'MAD', 'opening_minor' => 60000]);
    [$food, $rent, $travel, $eating, $books, $fun] = array_map(fn (array $row) => $record('categories', ['name' => $row[0], 'module' => 'finance', 'color' => $row[1]]), [
        ['Groceries', '#25795a'], ['Room and bills', '#2f72b4'], ['Transport', '#94610c'], ['Eating out', '#c04e31'], ['Books and tools', '#75489c'], ['Free time', '#b03a68'],
    ]);
    foreach (range(5, 0) as $back) {
        $month = $today->startOfMonth()->subMonths($back);
        $limit = $back ? $month->daysInMonth : $today->day;
        $entries = [];
        $entry = function (string $title, string $kind, int $amount, int $day, $category = null, $account = null) use (&$entries, $month, $limit, $bank) {
            if ($day <= $limit) {
                $entries[] = ['title' => $title, 'kind' => $kind, 'amount_minor' => $amount * 100, 'account_id' => ($account ?? $bank)->id, 'category_id' => $category?->id, 'occurred_on' => $month->day($day)->toDateString()];
            }
        };
        $entry('Grant', 'income', 1900, 3);
        $entry('Freelance website', 'income', [2600, 3400, 2100, 3900, 2800, 3600][$back], 14);
        $entry('Room rent', 'expense', 1200, 2, $rent);
        $entry('Electricity and water', 'expense', mt_rand(140, 210), 6, $rent);
        foreach ([4, 11, 18, 25] as $day) {
            $entry(['Weekly groceries', 'Market produce'][mt_rand(0, 1)], 'expense', mt_rand(165, 290), $day, $food, $day === 11 ? $cash : null);
        }
        foreach ([5, 13, 21, 27] as $day) {
            $entry(['Lunch with friends', 'Coffee and work', 'Dinner out'][mt_rand(0, 2)], 'expense', mt_rand(38, 140), $day, $eating, $cash);
        }
        $entry('Train to Casablanca', 'expense', 160, 9, $travel);
        $entry('Bus pass', 'expense', 150, 1, $travel);
        $entry(['Reference book', 'Domain name', 'Keyboard', 'Course book'][mt_rand(0, 3)], 'expense', mt_rand(110, 420), 16, $books);
        $entry('Climbing hall', 'expense', 220, 8, $fun);
        usort($entries, fn (array $a, array $b) => $a['occurred_on'] <=> $b['occurred_on']);
        $many('transactions', $entries);
    }
    foreach ([[$food, 1000], [$eating, 450], [$travel, 350], [$books, 400], [$fun, 300]] as [$category, $amount]) {
        $record('budgets', ['category_id' => $category->id, 'currency' => 'MAD', 'month_on' => $today->startOfMonth()->toDateString(), 'amount_minor' => $amount * 100]);
    }
    $many('subscriptions', [
        ['title' => 'Phone plan', 'account_id' => $bank->id, 'category_id' => $rent->id, 'amount_minor' => 9900, 'due_on' => $date(6), 'recurrence' => 'monthly'],
        ['title' => 'Music', 'account_id' => $bank->id, 'category_id' => $fun->id, 'amount_minor' => 4500, 'due_on' => $date(11), 'recurrence' => 'monthly'],
    ]);
    $many('savings', [
        ['title' => 'New laptop', 'currency' => 'MAD', 'target_minor' => 1200000, 'saved_minor' => 745000, 'due_on' => $date(150)],
        ['title' => 'Atlas weekend', 'currency' => 'MAD', 'target_minor' => 150000, 'saved_minor' => 120000, 'due_on' => $date(22)],
    ]);

    // Goals and the routines that carry them.
    $reading = $record('goals', ['title' => 'Read twelve books', 'horizon' => 'long', 'target' => 12, 'progress' => 9, 'unit' => 'books', 'due_on' => $date(60)]);
    $running = $record('goals', ['title' => 'Run ten kilometres', 'horizon' => 'short', 'target' => 10, 'progress' => 7, 'unit' => 'km', 'due_on' => $date(45)]);
    $many('goals', [
        ['title' => 'Publish five case studies', 'horizon' => 'short', 'target' => 5, 'progress' => 4, 'unit' => 'studies', 'due_on' => $date(12)],
        ['title' => 'Hold ten practice talks', 'horizon' => 'long', 'target' => 10, 'progress' => 3, 'unit' => 'talks', 'due_on' => $date(120)],
    ]);
    $many('goal-milestones', [
        ['title' => 'Finish the autumn reading list', 'goal_id' => $reading->id, 'due_on' => $date(22)],
        ['title' => 'Five kilometres without a pause', 'goal_id' => $running->id, 'due_on' => $date(-14), 'completed' => true],
    ]);
    foreach ([['Read for twenty minutes', 'boolean', 1, null, 86, $reading], ['Walk or run', 'boolean', 1, null, 72, $running], ['Drink water', 'numeric', 8, 'glasses', 90, null], ['Write a daily reflection', 'boolean', 1, null, 58, null]] as [$title, $kind, $target, $unit, $chance, $goal]) {
        $habit = $record('habits', ['title' => $title, 'kind' => $kind, 'target' => $target, 'unit' => $unit, 'start_on' => $date(-70), 'frequency' => 'daily', 'goal_id' => $goal?->id]);
        foreach (range(-69, 0) as $offset) {
            // Routines grow: early weeks have more gaps than recent ones.
            if (mt_rand(0, 99) < $chance + $offset * .5 + 8) {
                $checkIns->completion($user, $habit->id, $date($offset), $kind === 'numeric' ? ($offset === 0 ? 5 : mt_rand(5, 9)) : 1);
            }
        }
    }

    // A private journal and notes for the courses.
    foreach (array_reverse([[0, 'A clear morning', 'good', 'The case study finally reads well. Kept the first hour for writing and left the phone in the other room.', 'Finished the first case study'],
        [-1, 'Slow start, good end', 'neutral', 'Too many small tasks before lunch. The evening walk along the ramparts helped.', null],
        [-2, 'Studio critique', 'great', 'Nadia liked the order of the screens. Two changes left before the final version.', 'Presented without notes'],
        [-4, 'Rain and SQL', 'good', 'Read query plans until they made sense. The index on the date column was the answer.', null],
        [-5, 'Tired', 'low', 'Slept badly. Moved the run to tomorrow and closed the laptop early.', null],
        [-7, 'Seven kilometres', 'great', 'Longest run so far. The last kilometre was the best one.', 'Ran seven kilometres'],
        [-9, 'Planning the Atlas', 'good', 'Four of us will go to Imlil. I look for the guest house, Salma for the bus.', null],
        [-12, 'Quiet Sunday', 'good', 'Cooked for the week and finished book nine.', 'Finished book nine'],
        [-15, 'Interview practice', 'neutral', 'Answers were too long. Next time one example each.', null]]) as [$offset, $title, $mood, $text, $achievement]) {
        $record('journal', ['title' => $title, 'entry_on' => $date($offset), 'mood' => $mood, 'description' => $text, 'achievements' => $achievement]);
    }
    $many('notes', [
        ['title' => 'Studio critique notes', 'pinned' => true, 'course_id' => $design->id, 'description' => "Clarify the **reading order** and make feedback easier to find.\n\n- One action per screen\n- Labels say what happens\n- Show the empty state first"],
        ['title' => 'Transaction isolation', 'pinned' => true, 'course_id' => $data->id, 'description' => "`READ COMMITTED` stops dirty reads. `SERIALIZABLE` behaves as if transactions ran one after another."],
        ['title' => 'Questions for the shop owner', 'project_id' => $app->id, 'description' => "1. How do you take orders today?\n2. What goes wrong most often?\n3. Who sends the invoice?"],
        ['title' => 'Cache headers', 'course_id' => $web->id, 'description' => '`no-cache` stores and asks again. `no-store` never stores.'],
        ['title' => 'Imlil packing list', 'project_id' => $trip->id, 'description' => "- Warm layer\n- Head lamp\n- Two litres of water\n- Cash for the guest house"],
        ['title' => 'Book list', 'goal_id' => $reading->id, 'description' => 'Three left for this year. Start with the shortest.'],
    ]);

    // Focus sessions of the last three weeks.
    $now = CarbonImmutable::now('UTC');
    $sessions = [];
    foreach (range(-20, 0) as $offset) {
        foreach (range(1, $offset === 0 ? 2 : mt_rand(0, 4)) as $index) {
            if ($offset !== 0 && $index === 0) {
                continue;
            }
            $finished = $offset === 0 ? $now->subMinutes($index * 40) : $today->addDays($offset)->setTime(8 + $index * 2, mt_rand(0, 50))->utc();
            $seconds = [1500, 1500, 3000][mt_rand(0, 2)];
            $sessions[] = ['user_id' => $user->id, 'course_id' => [$web, $data, $design, $mobile][mt_rand(0, 3)]->id, 'kind' => 'focus', 'state' => 'completed', 'study' => true,
                'duration_seconds' => $seconds, 'finished_at' => $finished, 'created_at' => $finished->subSeconds($seconds), 'updated_at' => $finished];
        }
    }
    DB::table('focus_sessions')->insert($sessions);

    // Seeding happens in one moment. Move what belongs to the past back to its own day.
    foreach (DB::table('tasks')->where('user_id', $user->id)->whereNotNull('completed_at')->where('due_on', '<', $date())->get(['id', 'due_on']) as $task) {
        DB::table('tasks')->where('id', $task->id)->update(['completed_at' => CarbonImmutable::parse($task->due_on, $zone)->setTime(17, 20)->utc()]);
    }
    $log = DB::table('activity_logs')->where('user_id', $user->id)->orderBy('id')->pluck('id');
    foreach ($log as $position => $id) {
        $age = (int) round((1 - $position / max(1, count($log) - 1)) * 52);
        $moment = $age ? $today->subDays($age)->setTime(mt_rand(8, 20), mt_rand(0, 59))->utc() : $now->subMinutes(count($log) - $position);
        DB::table('activity_logs')->where('id', $id)->update(['created_at' => $moment, 'updated_at' => $moment]);
    }

    $user->notify(new WorkspaceReminder(['source' => 'projects', 'record_id' => $portfolio->id, 'title' => 'Review your portfolio deadline']));
    $user->notify(new WorkspaceReminder(['source' => 'exams', 'record_id' => $critique->id, 'title' => 'Design systems critique in four days']));
    DB::table('planner_entries')->insert([
        'user_id' => $user->id, 'period' => 'day', 'starts_on' => $date(),
        'priorities' => json_encode(['Finish the portfolio case study', 'Prepare the project review', 'Book the guest house'], JSON_THROW_ON_ERROR),
        'notes' => 'Keep the first hour for writing. Take the sketches to the studio.', 'created_at' => now(), 'updated_at' => now(),
    ]);
});

echo "Synthetic records are ready. Sign in using {$email} and your temporary password.\n";
