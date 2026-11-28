<?php

$failed = false;
$count = 0;
foreach (['app', 'bootstrap', 'config', 'database', 'public', 'routes', 'scripts', 'tests'] as $directory) {
    $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator(__DIR__.'/../'.$directory, FilesystemIterator::SKIP_DOTS));
    foreach ($files as $file) {
        if ($file->getExtension() !== 'php' || str_contains($file->getPathname(), DIRECTORY_SEPARATOR.'cache'.DIRECTORY_SEPARATOR)) {
            continue;
        }
        $count++;
        exec(escapeshellarg(PHP_BINARY).' -l '.escapeshellarg($file->getPathname()).' 2>&1', $output, $status);
        if ($status !== 0) {
            $failed = true;
            fwrite(STDERR, implode(PHP_EOL, $output).PHP_EOL);
        }
        $output = [];
    }
}
echo "Checked $count PHP files.".PHP_EOL;
exit((int) $failed);
