<?php

declare(strict_types=1);

function postgres(string $tool, array $arguments, string $directory, bool $capture = false): string
{
    $binary = $directory.DIRECTORY_SEPARATOR.$tool.(PHP_OS_FAMILY === 'Windows' ? '.exe' : '');
    if (! is_file($binary)) {
        throw new RuntimeException("PostgreSQL tool missing at $binary. Supply the installed bin directory using --bin.");
    }
    $process = proc_open([$binary, ...$arguments], [STDIN, $capture ? ['pipe', 'w'] : STDERR, STDERR], $pipes, options: ['bypass_shell' => true]);
    if (! is_resource($process)) {
        throw new RuntimeException("Could not start $tool.");
    }
    $output = '';
    if ($capture) {
        $output = stream_get_contents($pipes[1]);
        fclose($pipes[1]);
    }
    $status = proc_close($process);
    if ($status !== 0) {
        throw new RuntimeException("$tool exited with code $status.");
    }

    return trim($output);
}

function backup(array $options, array $connection, string $bin): array
{
    $database = $options['database'] ?? '';
    if (! preg_match('/^[A-Za-z0-9_][A-Za-z0-9_-]{0,62}$/D', $database)) {
        throw new InvalidArgumentException('Supply the local database name using --database.');
    }
    $directory = $options['output'] ?? dirname(__DIR__, 2).DIRECTORY_SEPARATOR.'backups';
    if (! is_dir($directory) && ! mkdir($directory, 0700, true) && ! is_dir($directory)) {
        throw new RuntimeException('Could not create the backup directory.');
    }
    $archive = realpath($directory).DIRECTORY_SEPARATOR.'lifeos-'.gmdate('Ymd-His').'-'.bin2hex(random_bytes(8)).'.dump';
    $temporary = $archive.'.tmp';
    $checksumFile = $archive.'.sha256';
    try {
        postgres('pg_dump', [...$connection, "--dbname=$database", '--format=custom', "--file=$temporary"], $bin);
        postgres('pg_restore', ['--list', $temporary], $bin, capture: true);
        $checksum = hash_file('sha256', $temporary);
        if (! $checksum || file_put_contents($checksumFile, $checksum.PHP_EOL) !== strlen($checksum.PHP_EOL) || ! rename($temporary, $archive)) {
            throw new RuntimeException('Could not save the backup and its checksum.');
        }
    } catch (Throwable $error) {
        if (is_file($checksumFile)) {
            unlink($checksumFile);
        }
        throw $error;
    } finally {
        if (is_file($temporary)) {
            unlink($temporary);
        }
    }

    return ['archive' => $archive, 'checksum' => $checksumFile, 'bytes' => filesize($archive)];
}

function recover(array $options, array $connection, string $bin): array
{
    $archive = realpath($options['archive'] ?? '');
    if (! $archive || ! is_file($archive) || strtolower(pathinfo($archive, PATHINFO_EXTENSION)) !== 'dump') {
        throw new InvalidArgumentException('Supply a custom-format .dump file using --archive.');
    }
    $sidecar = $archive.'.sha256';
    $expected = is_file($sidecar) ? trim((string) file_get_contents($sidecar)) : '';
    $actual = hash_file('sha256', $archive);
    if (! preg_match('/^[a-fA-F0-9]{64}$/D', $expected) || ! $actual || ! hash_equals($actual, strtolower($expected))) {
        throw new RuntimeException('The archive checksum does not match its SHA-256 file.');
    }
    postgres('pg_restore', ['--list', $archive], $bin, capture: true);

    $owner = $options['owner'] ?? $options['user'];
    $database = 'lifeos_recovered_'.bin2hex(random_bytes(16));
    postgres('createdb', [...$connection, '--maintenance-db=postgres', '--template=template0', "--owner=$owner", $database], $bin);
    try {
        postgres('pg_restore', [...$connection, "--dbname=$database", "--role=$owner", '--no-owner', '--no-privileges', '--single-transaction', $archive], $bin);
        $migrations = postgres('psql', [
            ...$connection, '-X', '-At', '--set=ON_ERROR_STOP=1', "--dbname=$database",
            "--command=SELECT count(*) FROM public.migrations WHERE EXISTS (SELECT 1 FROM public.migrations WHERE migration = '2026_01_01_000000_create_lifeos_tables');",
        ], $bin, capture: true);
        if (! preg_match('/^[1-9]\d*$/D', $migrations)) {
            throw new RuntimeException('The LifeOS base migration was not found.');
        }
    } catch (Throwable $error) {
        throw new RuntimeException("Could not verify the restore in the new database $database. ".$error->getMessage(), previous: $error);
    }

    return ['database' => $database, 'owner' => $owner, 'migration_count' => (int) $migrations];
}

try {
    $mode = $argv[1] ?? '';
    $allowed = match ($mode) {
        'backup' => ['database', 'user', 'port', 'bin', 'output'],
        'restore' => ['archive', 'user', 'port', 'bin', 'owner'],
        default => throw new InvalidArgumentException('Use backup --database=NAME --user=ROLE or restore --archive=FILE --user=ROLE.'),
    };
    $options = [];
    foreach (array_slice($argv, 2) as $argument) {
        [$key, $value] = array_pad(explode('=', $argument, 2), 2, '');
        $option = substr($key, 2);
        if (! str_starts_with($key, '--') || ! in_array($option, $allowed, true) || isset($options[$option]) || $value === '') {
            throw new InvalidArgumentException('Pass each supported option once using --name=value.');
        }
        $options[$option] = $value;
    }
    if (! isset($options['user'])) {
        throw new InvalidArgumentException('Supply the PostgreSQL login role using --user.');
    }
    $port = filter_var($options['port'] ?? '5432', FILTER_VALIDATE_INT, ['options' => ['min_range' => 1, 'max_range' => 65535]]);
    if ($port === false) {
        throw new InvalidArgumentException('Use a valid local PostgreSQL port.');
    }
    $bin = $options['bin'] ?? 'C:\Program Files\PostgreSQL\18\bin';
    $connection = ['--host=127.0.0.1', "--port=$port", '--username='.$options['user']];
    $result = $mode === 'backup' ? backup($options, $connection, $bin) : recover($options, $connection, $bin);
    echo json_encode($result, JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage().PHP_EOL);
    exit(1);
}
