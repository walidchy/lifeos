# LifeOS design system

LifeOS uses a warm neutral canvas, a pine accent, and a double-trail mark derived from two rising paths. The public homepage uses an editorial headline and actual workspace screens. In the workspace, align labels, values, and actions to a regular grid. Use the accent for primary actions, focus, and selected states.

## Foundations

| Area | Implementation |
| --- | --- |
| Type | Geist Variable for text and headings, with a system fallback and tabular numerals for metrics. The public headline uses Georgia italic for its second line. |
| Surfaces | `--bg` is the canvas, `--surface` is a raised reading surface, and `--surface-subtle` separates secondary controls. `--text`, `--muted`, and the border tokens follow the theme. |
| Semantic colors | Mint accents show selection or progress. Amber indicates attention, teal distinguishes positive values, and red indicates destructive actions or errors. Pair color with labels and values. |
| Controls | Use `--radius-control` for inputs, menu items and segmented controls, `--radius` for modules, and `--radius-large` for major public sections. Keep primary actions easy to find and tap. |
| Keyboard | Keep focus visible with `--focus`. Use semantic native controls and preserve focus when closing overlays. |
| Motion | Short opacity transitions use `--motion-enter` and `--ease-out`. Disable preview animation under `prefers-reduced-motion`. |
| Charts | Use `--chart-green`, `--chart-blue`, and `--chart-amber` across reports. Use direct labels, separate currencies, and display numeric values where users make comparisons. |
| Layout | The public header changes at 1050 px, showcase and workflow stack at 720 px, and redundant header registration disappears at 440 px. Auth uses a single column at 760 px. Workspace breakpoints remain in `style.css`. |

The workspace sidebar has five groups and collapses into an icon rail on desktop or opens as a keyboard-trapped drawer on mobile. The dashboard prioritizes the daily plan and pairs it with a small grid of directly actionable counts. Complex record forms use an end-aligned side panel with sticky save actions. Centered dialogs handle short forms and decisions. Preserve the underlying draft when displaying a secondary dialog.

## Demo screens

The homepage's desktop and mobile previews were captured from the running React application with Laravel and PostgreSQL. The synthetic demo account is `demo@lifeos.example`. Its rows come from `backend/scripts/seed-demo.php`.

To recreate the demo, point a temporary backend process at a separate, migrated PostgreSQL database named `lifeos_demo`. Use a separate database role or isolated local server and an alternate web port. From `backend`, set `LIFEOS_DEMO_PASSWORD` to a temporary password and run `php scripts/seed-demo.php`. The script refuses other database names and preserves an existing demo user. Clear the temporary process environment when finished. The production screenshots have already been captured, so viewing them requires no demo database.

## References and credits

- Geist is self-hosted and licensed under the SIL Open Font License. [Geist project](https://vercel.com/geist/introduction) · [License](../frontend/public/fonts/OFL-Geist.txt)
- Navigation and keyboard interaction inspiration. [Linear](https://linear.app/) · [Raycast](https://www.raycast.com/) · [Things](https://culturedcode.com/things/)
- Organization and financial presentation inspiration. [Notion](https://www.notion.com/product) · [Stripe Dashboard](https://stripe.com/payments/dashboard)
- The symbol and sample screenshots are original LifeOS assets.
