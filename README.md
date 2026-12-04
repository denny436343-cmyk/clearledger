# ClearLedger

Local-first desktop expense tracker built with **Electron**, **React**, **TypeScript**, and **SQLite (`sql.js`)**.

All financial data stays on your device in a single local SQLite `.db` database persisted with atomic temp-file + `fsync` + rename writes—no cloud account, no telemetry, and zero native ABI cross-packaging friction.

## Features

- **Overview Dashboard**: Live Net Worth, Monthly Income & Expenses with month-over-month deltas, Net Cash Flow & Savings Rate, interactive 6-Month Cash Flow SVG chart, Category Breakdown donut, Budget Pulse meters, and recent transactions.
- **Searchable, Filterable Ledger**: Instant search across payee/notes/category/account, filters by account, category, type (`expense` / `income` / `transfer`), status (`cleared` / `pending`), and date range, sortable columns, inline status toggling, and full CRUD.
- **Monthly Budgets**: Category spending envelopes with live actual-vs-limit progress, inline limit editing, and one-click copy from the previous month.
- **Accounts & Categories**: Checking, savings, credit card, cash, and investment accounts with live computed balances; custom color-coded expense and income categories.
- **Local SQLite Persistence & Portability**:
  - Versioned schema migrations (`schema_migrations`)
  - Atomic `.db` writes (`tmp` → `fsync` → `rename`)
  - Integrity-checked `.db` Backup & Restore
  - RFC-4180 CSV Import (with duplicate detection & automatic category matching) and CSV Export
- **Light & Dark Themes**: Crisp Light, Dark, and System-adaptive themes with tabular numeric typography.

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

## Windows x64 Installer Build

ClearLedger packages a Windows x64 NSIS installer cleanly on Linux, macOS, or Windows without Wine32 using a custom `build/installer.nsi` script and `sql.js` WebAssembly SQLite:

```bash
npm run pack:win
```

Output artifacts in `release/`:
- `ClearLedger-Setup-1.0.0.exe`

## License

MIT
