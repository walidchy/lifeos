# LifeOS progress

## 29 November 2026

- Consolidated the nested backend ignore files and removed leftover local animation downloads and verification logs.
- Revised the GitHub README for new visitors and consolidated Windows operations, tests, and demo setup in the local development guide.
- Made `Start-LifeOS.bat` the sole Windows launcher. Verified read-only preflight, invalid arguments and the already-in-use port check.
- Pushed the cleanup milestone at `92db769`. It removed unused styling packages and scaffolding and consolidated security and gallery entry points.
- Kept bilingual homepage authorship, device theme and list density. Replaced the third-party player and assets with original startup dots and an SVG completion mark. The public browser tests exercise both animations and reduced motion.
- Current checks passed 59 PHPUnit cases, 62 HTTP checks, five Vitest cases and eight focused Chromium cases, plus lint, type checking and production build. The earlier full run covered 45 Chromium cases with one desktop duplicate skipped. Isolated migration, rollback, restore and upgrade results remain in the report.
- The application's day-to-day setup uses native PostgreSQL on port 5432. Test and demo work used isolated databases. Existing local credentials and the application key were preserved.
- Hosted CI troubleshooting and production infrastructure are deferred. The last investigated hosted browser job showed a PHP test server crash. The earlier diagnostics remain in the local Git stash `Deferred LifeOS hosted CI and browser diagnostics`.

[Final verification and remaining work](docs/FINAL_REPORT.md) · [Windows setup](README.md#windows-setup) · [User guide](docs/user-guide.md) · [Portfolio gallery](docs/screenshots/index.md)
