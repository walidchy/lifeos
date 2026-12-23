# LifeOS user guide

Open LifeOS at `http://127.0.0.1:5173/` after starting the local services. These examples use the English interface. [First installation](../README.md#windows-setup) · [Local development and upgrades](local-development.md)

## Set up your workspace

1. Select **Create an account** on the welcome page, then choose your name, language, time zone, and default currency. Select **Continue** to choose the modules you want to see, then **Open workspace** to save your choices. Use **Log in** on later visits.
2. Open **Settings** to choose visible modules, adjust your grading scale, and set your reminder quiet period. In **Appearance**, choose Light, Dark, or Follow device, and choose Comfortable or Compact lists. Appearance choices are saved in the current browser. Use **Categories** and **Tags** to organize records. Categories are scoped to a module, while tags can be reused on supported records.
3. On small screens, use the menu button to open the grouped navigation. Use the search icon or `Ctrl+K` (`⌘K` on macOS) to find records, open pages, or start an action like **New note**. Search also matches note and journal text. Use the arrow keys to select a result, then Enter to open it. **Quick create** opens common forms from any workspace page. See **Settings → Keyboard shortcuts** for the available keys.
4. Use the account menu to reach **Profile** or **Sign out**. Profile lets you update your name, change your email or password, export your data, or permanently delete your account. Email changes and account deletion require your current password. Password reset requires configured mail delivery.

## Work with lists and forms

Select **New** to add a record. Select its title where available, or the pencil icon, to view or edit it. The trash icon asks you to confirm deletion. Shared record lists offer sorting, search, and pagination. Searchable relationship fields have a **Search options** control for searching or paging through records before selecting one. If you close a modified form, choose **Keep editing** to return to your draft or **Discard changes** to leave. Keep the form open if a validation message appears, correct the highlighted fields, and save again.

## Plan and focus

| Module | How to use it |
| --- | --- |
| Dashboard | Follow the sun: today's classes and events lie on its path, and the line under the greeting names the next one. Select a label to open its record. Review priorities, focus minutes, unread notices and module summaries. In **Customize**, use a drag handle or move arrows to reorder, check boxes to show or hide, and select a standard or full-width widget. Width preferences apply when the screen can show two columns. Confirm with **Save**, or use **Reset layout** and save to restore defaults. |
| Today | Open **Today** from the sidebar for the current day's priorities, tasks, habits, schedule, and deadline links. Select **Open planner** to edit the priorities. |
| Tasks | Add a title and optional date, priority, repeat rule, reminder, category, tags, or linked record. Use the list, Kanban, or date-grouped timeline, or open the calendar filtered to tasks. Use the move handle in the list or board. Select checkboxes to complete, archive, restore, or delete several tasks together. |
| Daily planner | Select a date. Use **Morning plan** for up to three priorities and a note. Return to **Evening reflection** to write about the day. Select **Save daily plan** after each edit. |
| Reviews | Open **Weekly review**, **Monthly review**, or **Yearly review** in the planner. Pick a date in the period to see task completions, missed deadlines, habits, study time, cash flow, and goal updates. Each period stores its own reflection. |
| Calendar | Choose the **Month** grid or a **Day** or **Week** agenda. On a phone, tap a date in the month grid to see its agenda and add an event. Bookmark the calendar URL to reopen the selected date and filters. Search by title or source and use **Export ICS** for the selected range and filters. Drag a one-off event onto another visible day, or open it and use its date and duration fields. An amber warning identifies overlaps among visible timed entries. Recurring events use the series editor. [Calendar API](api.md#module-actions-and-exports) |
| Projects | Switch among grid, list, and board. On the board, drag a project to another status or select a status on its card. Open a project to check linked tasks, deadlines and milestones. Completed linked tasks contribute to its progress bar. |
| Focus timer | Choose a duration and start a focus session or break. Link a focus session to a task or course and optionally count it as study. Pause, resume across reloads, and inspect the session history. Save an optional goal in minutes, open **Fullscreen focus** for the timer alone, and enable the completion tone during your visit if desired. |

## Manage money

1. In **Finance → Accounts**, create a cash or bank account and choose its currency and opening balance. The currency stays fixed after creation. To create the first account from a transaction form, select **Create an account first**. LifeOS returns to the draft with the account selected.
2. Use **Add income**, **Add expense**, or the **Transactions** tab to record activity. For a transfer, pick different accounts in the same currency. Transfers change the account balances and leave income and expense totals unchanged. The **Transaction type** filter narrows the list.
3. On **Overview**, choose a report month and currency to compare trends and see spending by category. Use **Export month CSV** to download that month's ledger. The **Transactions** tab can import or export the full ledger. Start from an exported file to see the expected CSV columns. [Finance CSV requirements](api.md#module-actions-and-exports)
4. In **Budgets**, choose an existing finance category, currency, month, and limit. For an in-progress month with at least seven elapsed days and recorded spending, LifeOS estimates month-end spending at the current daily pace. Open **How the forecast is calculated** to see the formula. In **Savings goals**, set a target and record progress as you set money aside.
5. In **Subscriptions**, set an amount, account, first charge date, and repeat interval. Clear **Active** to pause a subscription. Re-enable it to resume the original schedule from your local reactivation date. Keep the scheduler running if you want LifeOS to post due entries automatically. Entries are bookkeeping records.

## Track habits, studies, and goals

| Module | How to use it |
| --- | --- |
| Habits | Create a check-off or numeric habit and choose its schedule and start date. Use **Check in** or **Log value** to record today. Select an editable day in the heatmap to adjust its entry. Edit a habit's status to pause or archive it and use the status tabs to find it later. |
| Education setup | Create an academic year, a semester inside it, and courses linked to the semester. Add professors as needed. Set each course coefficient and enter document URLs in the **Links** field. |
| Classes and deadlines | Create a **Class** with its course, day, times, and room. View the week as a timetable, with one colour for each course, and move between weeks. A phone shows the same week as a list. Add exam and assignment dates under their tabs. Select **Plan revision** beside an exam to prefill a study session with the exam and course. |
| Grades and study | Add grades and use the **Grade simulator** for what-if calculations. In **Study planner**, log or schedule revision and set **Weekly study objectives** for selected courses. Course progress shows completed manual logs and countable timed study separately before summing them. Use the week controls to revisit past objectives. |
| Goals | Create a short- or long-term goal with a target, unit, and due date. Open the goal to update progress, add milestones, inspect its linked tasks or habits, and switch the history period. Use the status field to complete or archive it. |

## Keep private notes and review progress

| Module | How to use it |
| --- | --- |
| Journal | Pick a calendar day and select **New entry**. Write your reflection in Markdown, add a mood, achievements, and tags. Use the calendar, date picker, tag filter, or search to find entries. **Export journal** downloads JSON. **Delete all journal entries** asks for your current password. |
| Knowledge notes | Create a note with Markdown, tags, and an optional category, course, project, or goal. Open a note and select **Pin note** to move it ahead of other notes or **Export Markdown** to download it. Filters and search still apply. **Course notes** in Education opens the course's notes directly. |
| Notifications | Open the inbox from the bell. Follow a reminder to its record or mark it read. Set **Snooze** to an hour, a day, or a week to hide an unread reminder. In **Snoozed**, see its return time or send it back now. New notices depend on the scheduler and your quiet hours. |
| Analytics | Choose a week, month, or year and an anchor date. Review task completion, habits, study time, goal progress, spending, and budgets. Choose **Report to export**, then **Export CSV** to download the selected report. |

## Back up and recover

Use **Profile → Export data** for a readable copy of your records. Use the PostgreSQL utility for a restorable copy and keep it with your original application key. [Backup and recovery](recovery.md)
