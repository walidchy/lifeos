# LifeOS user guide

Open [LifeOS](http://127.0.0.1:5173/) after starting the local services. The [Windows setup instructions](../README.md#windows-setup) cover installation, upgrading, and shutting down. The examples below use the English interface.

## Set up your workspace

1. Select **Create an account** on the welcome page, then choose your name, language, time zone, and default currency. Select **Continue** to choose the modules you want to see, then **Open workspace** to save your choices. Use **Log in** on later visits.
2. Open **Settings** to choose visible modules, adjust your grading scale, and set your reminder quiet period. In **Appearance**, choose Light, Dark, or Follow device, and choose Comfortable or Compact lists. Appearance choices are saved in the current browser. Use **Categories** and **Tags** to organize records. Categories are scoped to a module, while tags can be reused on supported records.
3. On small screens, use the menu button to open the grouped navigation. Use the search icon or `Ctrl+K` (`⌘K` on macOS) to find records, open pages, or start an action like **New note**. Search also matches note and journal text. Use the arrow keys to select a result, then Enter to open it. **Quick create** also opens common record forms from any workspace page.
4. Use the account menu to reach **Profile** or **Sign out**. Profile lets you update your name, change your email or password, export your data, or permanently delete your account. Email changes and account deletion require your current password. Password reset requires configured mail delivery.

## Work with lists and forms

Select **New** to add a record. Select its title where available, or the pencil icon, to view or edit it. The trash icon asks you to confirm deletion. Shared record lists offer sorting, search, and pagination. Searchable relationship fields have a **Search options** control for searching or paging through records before selecting one. If you close a modified form, choose **Keep editing** to return to your draft or **Discard changes** to leave. Keep the form open if a validation message appears, correct the highlighted fields, and save again.

## Plan and focus

| Module | How to use it |
| --- | --- |
| Dashboard | Review the daily plan, focus minutes, unread notifications, upcoming events, monthly cash flow, project progress, academic deadlines, and goals. Select **Customize** to show, hide, or reorder widgets. To restore the original order and visibility, select **Reset layout**, then **Save**. Switch currencies in the finance widget when multiple currencies are present. |
| Today | Open **Today** from the sidebar for the current day's priorities, tasks, habits, schedule, and deadline links. Select **Open planner** to edit the priorities. |
| Tasks | Add a title and optional date, priority, repeat rule, reminder, category, tags, or linked record. Use the list, Kanban, or date-grouped timeline, or open the calendar filtered to tasks. Use the move handle in the list or board. Select checkboxes to complete, archive, restore, or delete several tasks together. |
| Daily planner | Select a date, write up to three priorities and a quick note, then choose **Save daily plan**. Review your schedule and upcoming deadlines alongside the plan. You can return later to add an end-of-day review. |
| Weekly review | Open the review from the planner tabs. Choose a date in the week to see task completions, missed deadlines, habits, study time, cash flow, and goal updates. Use **Save reflection** to keep your notes for the next week. |
| Calendar | Choose **Day**, **Week**, or **Month**. Use the arrows, **Today**, or the date picker to move. Search by title or select a source. Use **New event** for a timed or all-day event and **Export ICS** for the selected range and filters. [ICS format and repeat limits](api.md#module-actions-and-exports) |
| Projects | Switch between grid and list, or filter by status. Open a project to see its progress, linked tasks, deadlines, and milestones. Add a task directly from the project to link it. Completed linked tasks contribute to the progress bar. |
| Focus timer | Choose a focus session or a break and set its duration. A focus session can link to a task or course and count as study time. You can pause, reload the page, and resume. Cancelled sessions remain in history and contribute zero focus time. |

## Manage money

1. In **Finance → Accounts**, create a cash or bank account and choose its currency and opening balance. The currency stays fixed after creation. To create the first account from a transaction form, select **Create an account first**. LifeOS returns to the draft with the account selected.
2. Use **Add income**, **Add expense**, or the **Transactions** tab to record activity. For a transfer, pick different accounts in the same currency. Transfers change the account balances and leave income and expense totals unchanged. The **Transaction type** filter narrows the list.
3. On **Overview**, choose a report month and currency to compare trends and see spending by category. Use **Export month CSV** to download that month's ledger. The **Transactions** tab can import or export the full ledger. Start from an exported file to see the expected CSV columns. [Finance CSV requirements](api.md#module-actions-and-exports)
4. In **Budgets**, choose an existing finance category, currency, month, and limit. In **Savings goals**, set a target and update the saved amount as you set money aside. Savings progress is entered manually.
5. In **Subscriptions**, set an amount, account, first charge date, and repeat interval. Clear **Active** to pause a subscription. Re-enable it to resume the original schedule from your local reactivation date. Keep the scheduler running if you want LifeOS to post due entries automatically. Entries are bookkeeping records.

## Track habits, studies, and goals

| Module | How to use it |
| --- | --- |
| Habits | Create a check-off or numeric habit and choose its schedule and start date. Use **Check in** or **Log value** to record today. Select an editable day in the heatmap to adjust its entry. Edit a habit's status to pause or archive it and use the status tabs to find it later. |
| Education setup | Create an academic year, a semester inside it, and courses linked to the semester. Add professors as needed. Set each course coefficient and enter document URLs in the **Links** field. |
| Classes and deadlines | Create a **Class** with its course, day, times, and room. View the weekly timetable and move between weeks. Add exam and assignment dates under their tabs. Select **Plan revision** beside an exam to prefill a study session with the exam and course. |
| Grades and study | Add a grade with its score, maximum, and weight. Under **Grades**, enter an expected score in the **Grade simulator** to project a course average. Use **Study planner** to log or schedule revision and mark planned sessions complete. The Focus timer shows its timed study separately. |
| Goals | Create a short- or long-term goal with a target, unit, and due date. Open the goal to update progress, add milestones, inspect its linked tasks or habits, and switch the history period. Use the status field to complete or archive it. |

## Keep private notes and review progress

| Module | How to use it |
| --- | --- |
| Journal | Pick a calendar day and select **New entry**. Write your reflection in Markdown, add a mood, achievements, and tags. Use the calendar, date picker, tag filter, or search to find entries. **Export journal** downloads JSON. **Delete all journal entries** asks for your current password. |
| Knowledge notes | Create a note with Markdown, tags, and an optional category, course, project, or goal. Use the filters or search to find it. **Course notes** in Education opens the course's notes directly. |
| Notifications | Open the bell menu to see saved notices. Follow a notice to its record and mark notices read individually or together. Use **Settings → Reminders** to configure quiet hours. The scheduler needs to be running for new notices to arrive. |
| Analytics | Choose a week, month, or year and an anchor date. Review task completion, habits, study time, goal progress, spending, and budgets. Choose **Report to export**, then **Export CSV** to download the selected report. |

## Back up and recover

Use **Profile → Export data** for a readable copy of your records. Use the PostgreSQL utility for a restorable copy and keep it with your original application key. [Backup and recovery](recovery.md)
