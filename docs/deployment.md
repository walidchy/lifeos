# Managed deployment

Publish Laravel and the Vite app under the same registrable domain. For example, use `app.example.com` and `api.example.com` with HTTPS on both. Sanctum uses first-party session cookies. The frontend reads the `XSRF-TOKEN` cookie and copies it into the CSRF header. The session cookie itself is HTTP-only. [Laravel Sanctum SPA configuration](https://laravel.com/docs/12.x/sanctum#spa-authentication)

## PostgreSQL and Laravel

1. Create a managed PostgreSQL database and enable its backup and TLS settings. Attach it to a Laravel-compatible managed host. Laravel Cloud can run the app, provision PostgreSQL, and execute the scheduler. [Laravel Cloud](https://cloud.laravel.com/)
2. Use `backend/` as the application source. If the host requires the Laravel application at repository root, connect a backend-only branch or repository. Set the document root to `public/` and enable PHP 8.2 or newer with PDO PostgreSQL.
3. Install the Composer lockfile with `composer install --no-dev --prefer-dist --optimize-autoloader --no-interaction`. Generate a persistent `APP_KEY` at initial setup and store it as a host secret. Set the PostgreSQL environment variables and run `php artisan migrate --force` in the deployment release phase.
4. Set the application values below and run `php artisan config:cache` after the host has injected the environment.
5. Enable the host’s Laravel scheduler. On a host with cron, run `php artisan schedule:run` from the backend every minute. [Laravel deployment](https://laravel.com/docs/12.x/deployment) and [Laravel scheduler](https://laravel.com/docs/12.x/scheduling#running-the-scheduler)
6. For optional email, configure SMTP and set `LIFEOS_MAIL_ENABLED=true`. Run `php artisan queue:work database --tries=1` as a supervised process for queued reminders.

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://api.example.com
FRONTEND_URL=https://app.example.com
SANCTUM_STATEFUL_DOMAINS=app.example.com
SESSION_DOMAIN=.example.com
SESSION_DRIVER=database
SESSION_ENCRYPT=true
SESSION_SECURE_COOKIE=true
SESSION_SAME_SITE=lax
DB_CONNECTION=pgsql
DB_SSLMODE=require
CACHE_STORE=database
QUEUE_CONNECTION=database
LIFEOS_MAIL_ENABLED=false
```

## Vercel

Create a Vercel Vite project with root directory `frontend`, install command `npm ci`, build command `npm run build`, and output directory `dist`. Set `VITE_API_ORIGIN=https://api.example.com` as a public build setting and attach `app.example.com`. The checked-in SPA rewrite handles direct links to nested routes. [Vercel rewrites](https://vercel.com/docs/routing/rewrites)

Exercise registration, login, logout, private records, and password reset from the deployed origin. Check the API health endpoint at `/up` and evaluate scheduled work before enabling production notifications. The deployment instructions are provided for a future release. This project was verified locally on Windows.
