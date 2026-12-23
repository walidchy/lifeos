# What is tested, and what is not

LifeOS is ready for private use on your own computer. It has not been hosted publicly.

## Tests

| Check | What it covers |
| --- | --- |
| `composer test` | 65 tests against a disposable PostgreSQL database: ownership of every record type, recurrence, budgets and balances, imports, reviews, time zones and daylight saving, sessions and password resets. |
| `npm run test:api` | 65 checks over HTTP. They create, read, change and delete each of the 25 record types and call the reports, exports and imports. |
| `npm run e2e` | 27 journeys in Chromium, each on a desktop and a phone screen: registration, planning, tasks, calendar, money, habits, study, notes, focus timer, search, French, dark theme, the front page and the offline page. No page may be wider than its screen. |
| `npm test`, `npm run lint`, `npm run build` | Shared components, translation, types and the production build. |

GitHub runs all of them on every push, and also restores a database backup into a fresh database. [Workflow](../.github/workflows/ci.yml)

Not tested: Firefox, Safari, physical phones, screen readers, real mail delivery and many people using it at once.

## Known limits

| Part | Limit |
| --- | --- |
| Calendar | A recurring event is edited as a series. There is no exception for a single date and no Google Calendar connection. |
| Money | No bank connection and no conversion between currencies. Each report shows one currency. |
| Notes | Tags, categories and pins, but no folders or links between notes. |
| Study | Course documents are kept as links, not as uploads. |
| Notifications | An inbox in the app, and optional mail. No push messages. |
| Offline | The installed app opens an offline page. Records can only be read and saved with the server. |
| Languages | English and French. The layout can be mirrored for Arabic, but there is no Arabic translation yet. |
| Appearance | Theme and list density are saved per browser. |

## Security

Protected and tested: sessions with CSRF protection, Argon2id passwords, limits on sign-in attempts, access to a record only for its owner, private responses that are never cached, spreadsheet formulas made harmless in CSV exports, and checked size and format for imports. Markdown shows no raw HTML and no remote images.

Before a public release it still needs HTTPS with secure cookies, restricted proxies and hosts, a content security policy, a rehearsal of deployment and restore, monitoring, and ideally an independent review. Anyone with access to the database or its backups can read private entries, so keep both private. [Deployment notes](deployment.md) · [Backup and recovery](recovery.md) · [Report a vulnerability](../README.md#security-and-privacy)
