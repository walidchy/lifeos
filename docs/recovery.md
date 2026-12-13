# PostgreSQL backup and recovery

Run the PHP utility from PowerShell at the root of your LifeOS clone. It defaults to the PostgreSQL 18 Windows tools and the loopback service on port 5432. Supply `--bin=PATH` for a different installation or `--port=PORT` for a different local port. The database tools prompt for the PostgreSQL password when needed.

## Create a backup

```powershell
$backup = php .\backend\scripts\database.php backup --database=lifeos --user=lifeos | ConvertFrom-Json
$backup
```

Keep the `.dump` file and its `.dump.sha256` sidecar together. The custom-format archive includes the database schema and all rows visible to the backup role. Store it privately. Keep a separate secure copy of the application key and local configuration for recovery. [PostgreSQL backup format](https://www.postgresql.org/docs/18/app-pgdump.html)

## Verify by restoring into a new database

```powershell
$recovery = php .\backend\scripts\database.php restore ("--archive=" + $backup.archive) --user=postgres --owner=lifeos | ConvertFrom-Json
$recovery
```

To use an older backup, pass its full `.dump` path with `--archive`. Use an archive you created or obtained from a trusted source. The restore command verifies the checksum, creates a fresh `lifeos_recovered_*` database, restores the archive in one transaction, and checks for the LifeOS base migration. The PostgreSQL login needs permission to create a database and switch to the chosen owner role. [PostgreSQL restore options](https://www.postgresql.org/docs/18/app-pgrestore.html)

LifeOS CI restores a fresh backup and compares the migration counts. It also checks that recovery rejects a modified archive and a valid archive from an unrelated application.

## Use the recovered database

Review the recovered database in pgAdmin first. If you choose to use it, stop the local API and scheduler and set `DB_DATABASE` in `backend/.env` to the recovery database shown in the script output. Use the recovered database's owner credentials and your original application key. If the archive is from an older LifeOS release, apply the current schema from `backend` before restarting the servers.

```powershell
Set-Location backend
php artisan config:clear
php artisan migrate
```

The profile's JSON export is for accessing your own records. To recover the full application, use the PostgreSQL archive. Use the individual Calendar ICS and Finance CSV workflows for supported record imports.
