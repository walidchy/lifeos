# Security and privacy

Report suspected vulnerabilities to the maintainer privately through [GitHub Security](https://github.com/walidchy/lifeos/security) when private reporting is available. Keep personal records and credentials out of reports. Include the affected version and a brief description of the impact.

LifeOS uses Sanctum sessions backed by PostgreSQL. State-changing browser requests use Laravel's CSRF protection. The API limits authenticated traffic per user and sign-in traffic by address and account. Set `FRONTEND_URL` and `SANCTUM_STATEFUL_DOMAINS` to the intended frontend when changing the origin.

Passwords use Argon2id. Compatible older bcrypt hashes are upgraded after login. Accounts with a potentially truncated legacy password can use the password reset flow. Reset links are single-use, and a successful password change or reset invalidates existing sessions. Local reset delivery uses the configured mail transport.

The generic API scopes every record query to the current user. A form request validates resource-specific write fields and ownership. Policies cover record reads and mutations, and PostgreSQL checks linked owners for constrained relationships. Oversized record identifiers receive a 404. Authenticated reads and downloads use `Cache-Control: private, no-store`.

The service worker caches public build assets and the offline page. Finance, journal, authentication, and other API responses pass directly to Laravel. Journal entries and knowledge notes render Markdown without loading remote images or interpreting raw HTML. CSV rows are checked before import and exported cells are escaped for spreadsheet use.

Queued reminder jobs carry a notification ID. The text and recipient are resolved at delivery time. Account deletion removes the notification and owned records, so pending jobs for the deleted account have no recipient or record to resolve.

Keep only the example configuration under version control. For HTTPS hosting, set `APP_DEBUG=false` and `SESSION_SECURE_COOKIE=true`, preserve `APP_KEY`, and restrict the allowed frontend origin. Store database archives and their checksums privately. [Windows backup and recovery](docs/recovery.md)
