# Accounts, Income and Goals (data layer)

## Model (WatermelonDB schema v4, additive)

| Table | Key columns | Notes |
| --- | --- | --- |
| `accounts` | name, kind (cash/bank/wallet/savings/other), icon, color, opening_balance, balance_start_at, is_default, archived, sort_order, deleted_at | `primary` is seeded once (fixed id, so devices merge instead of duplicating) |
| `incomes` | account_id, amount > 0, category, note, occurred_at, source, deleted_at | |
| `goals` | name, icon, color, target_amount, target_date?, status, completed_at?, deleted_at | |
| `goal_entries` | goal_id, account_id, kind deposit/withdraw/purchase, amount > 0, expense_id?, deleted_at | |
| `transfers` | from_account_id, to_account_id, amount > 0, note, occurred_at, deleted_at | never Spent/Earned; a person entry with an account has a row whose id is the entry id and whose other side is `person:<id>`, kept matching the entry by every write and after every pull; cleared = `deleted_at` set |
| `expense_accounts` | id = expense_id, expense_id, account_id, created_at | missing link = default account; `account_id` is `person:<id>` when a person paid, which also adds a `transactions` row with the expense's id; sync re-derives that row after every pull |

The `expenses` table and every spending total are unchanged.

## Math (`src/lib/accountBalance.ts`, `availableBalance.ts`, `goalProgress.ts`)

- Balance = opening + incomes − expenses + transfers in − transfers out − goal deposits + goal withdrawals/releases. Items dated after `now` are left out.
- An expense counts against an account only when it happened on or after that account's `balance_start_at`. Anything dated earlier stays in Spent and History but never changes the account balance, because the opening balance already includes it.
- An expense linked to an account that was permanently deleted belongs to no account.
- Goal `saved` = deposits − withdrawals. `held` = saved − purchase release. "Mark as bought" moves the whole held pot back to the chosen account as a `purchase` entry and, if asked, adds a normal expense with a link, so the pot nets to 0.
- A goal in the bin is ignored on both sides, so its money goes back to the accounts.
- Available = sum of usable accounts (not archived, not in the bin). Net worth = Available + held in goals that are not in the bin.

## Sync

The core tables still use `pull_changes` / `push_changes`. The new tables use `pull_finance_changes` / `push_finance_changes` with their own cursor. If the server reports a missing function or table (PGRST202/204/205, 42P01, 42883, 404, "schema cache"), the app skips the finance tables for that run. Their local rows stay pending (WatermelonDB `experimentalRejectedIds`), and so do their tombstones. Pending finance rows do not show the sync pill as pending. Every run tries again.

Undoing a deleted person entry brings back the same entry id and the same movement id. Reused ids are kept in `tabkeep_sync_revived` until they are pushed, so a deletion that was already sent does not remove them again (`src/db/repositories/revive.ts`, `dropRevived` in `syncRunner.ts`).

## Backup

Backup v3 adds optional `accounts`, `transfers`, `incomes`, `goals`, `goalEntries` and `incomeCategories`. Expense links go into each expense record as `accountId` / `accountLinkedAt`. Older backups still restore and leave the finance tables as they are. The one exception is the movement of a person entry: a backup without accounts replaces every person and entry, so movements whose entry is not in the backup are removed from the accounts, including those of people who were permanently deleted earlier. Choose the account on the restored entry again to record it. A backup that includes accounts replaces them by id. A person entry carries its account as `accountId`; movements of deleted people stay in `transfers` with `person:deleted`. Restored entries and their movements keep their ids. If a restore fails, the changed records go back to how they were.

## SQL steps (run by hand)

1. Supabase Dashboard -> SQL Editor: run `supabase/migrations/005_accounts_income_goals.sql`. It is additive and safe to run again.
2. Optional: on a scratch Postgres, run `supabase/tests/finance_sync_test.sql` after `schema.sql` and 002-005.
3. Fresh project: run `schema.sql`, then 002, 003, 004 and 005.
