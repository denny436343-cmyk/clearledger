import { useState } from 'react';
import {
  Download,
  Upload,
  HardDriveDownload,
  HardDriveUpload,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AccountWithBalance,
  AppSettings,
  DatabaseInfo,
  ThemePreference,
} from '../types/domain';
import { formatBytes } from '../lib/format';
import { ConfirmModal } from '../components/ConfirmModal';

interface SettingsPageProps {
  settings: AppSettings;
  accounts: AccountWithBalance[];
  dbInfo: DatabaseInfo | null;
  onUpdateSettings: (partial: Partial<AppSettings>) => Promise<void>;
  onBackupDatabase: () => Promise<void>;
  onRestoreDatabase: () => Promise<void>;
  onExportCsv: () => Promise<void>;
  onImportCsv: () => Promise<void>;
  onSeedSampleData: () => Promise<void>;
  onResetDatabase: () => Promise<void>;
}

const CURRENCIES: Array<{ code: string; label: string }> = [
  { code: 'USD', label: 'USD ($) — US Dollar' },
  { code: 'INR', label: 'INR (₹) — Indian Rupee' },
  { code: 'EUR', label: 'EUR (€) — Euro' },
  { code: 'GBP', label: 'GBP (£) — British Pound' },
  { code: 'CAD', label: 'CAD ($) — Canadian Dollar' },
  { code: 'AUD', label: 'AUD ($) — Australian Dollar' },
  { code: 'JPY', label: 'JPY (¥) — Japanese Yen' },
  { code: 'CHF', label: 'CHF — Swiss Franc' },
  { code: 'SGD', label: 'SGD ($) — Singapore Dollar' },
  { code: 'AED', label: 'AED — UAE Dirham' },
  { code: 'NZD', label: 'NZD ($) — New Zealand Dollar' },
  { code: 'CNY', label: 'CNY (¥) — Chinese Yuan' },
  { code: 'HKD', label: 'HKD ($) — Hong Kong Dollar' },
  { code: 'KRW', label: 'KRW (₩) — South Korean Won' },
  { code: 'BRL', label: 'BRL (R$) — Brazilian Real' },
  { code: 'MXN', label: 'MXN ($) — Mexican Peso' },
  { code: 'ZAR', label: 'ZAR — South African Rand' },
];

export function SettingsPage({
  settings,
  accounts,
  dbInfo,
  onUpdateSettings,
  onBackupDatabase,
  onRestoreDatabase,
  onExportCsv,
  onImportCsv,
  onSeedSampleData,
  onResetDatabase,
}: SettingsPageProps) {
  const [confirmReset, setConfirmReset] = useState(false);
  const activeAccounts = accounts.filter((a) => !a.archived);

  return (
    <div className="page-scroll">
      <header className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            Customize appearance, currency, and local SQLite backups
          </p>
        </div>
      </header>

      <div className="settings-grid">
        {/* Appearance & Preferences */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">Preferences</h2>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">Theme</div>
              <div className="setting-desc">
                Choose Light, Dark, or follow your operating system
              </div>
            </div>
            <select
              id="settings-theme"
              className="select"
              style={{ width: 150 }}
              value={settings.theme}
              onChange={(e) =>
                void onUpdateSettings({ theme: e.target.value as ThemePreference })
              }
            >
              <option value="system">System</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">Display Currency</div>
              <div className="setting-desc">
                Used for formatting dashboard totals and budgets
              </div>
            </div>
            <select
              id="settings-currency"
              className="select"
              style={{ width: 220 }}
              value={settings.currency}
              onChange={(e) => void onUpdateSettings({ currency: e.target.value })}
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">Date Format</div>
              <div className="setting-desc">
                Controls how dates appear in the ledger and overview
              </div>
            </div>
            <select
              id="settings-date-format"
              className="select"
              style={{ width: 150 }}
              value={settings.dateFormat}
              onChange={(e) =>
                void onUpdateSettings({
                  dateFormat: e.target.value as AppSettings['dateFormat'],
                })
              }
            >
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
            </select>
          </div>

          <div className="setting-row">
            <div>
              <div className="setting-title">Default Account</div>
              <div className="setting-desc">
                Pre-selected when creating new transactions or importing CSV
              </div>
            </div>
            <select
              id="settings-default-account"
              className="select"
              style={{ width: 180 }}
              value={settings.defaultAccountId ?? ''}
              onChange={(e) =>
                void onUpdateSettings({
                  defaultAccountId: e.target.value ? Number(e.target.value) : null,
                })
              }
            >
              {activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Local SQLite Storage & Backups */}
        <div className="card">
          <div className="card-header">
            <h2 className="card-title">SQLite Storage & Backups</h2>
            {dbInfo && (
              <span className="pill pill-neutral tabular">
                Schema v{dbInfo.schemaVersion} · {formatBytes(dbInfo.sizeBytes)}
              </span>
            )}
          </div>

          <div className="settings-stack">
            {dbInfo && (
              <div>
                <div className="field-label" style={{ marginBottom: 6 }}>
                  Local Database File (Atomic Writes Enabled)
                </div>
                <div className="db-path-box mono">{dbInfo.dbPath}</div>
                <div
                  className="tabular"
                  style={{
                    display: 'flex',
                    gap: 16,
                    marginTop: 8,
                    fontSize: 12,
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span>{dbInfo.transactionCount} transactions</span>
                  <span>{dbInfo.accountCount} accounts</span>
                  <span>{dbInfo.categoryCount} categories</span>
                </div>
              </div>
            )}

            <div className="setting-row">
              <div>
                <div className="setting-title">SQLite Snapshot (.db)</div>
                <div className="setting-desc">
                  Save a full local backup or restore from a verified `.db` file
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  id="settings-backup-db"
                  className="btn btn-sm"
                  onClick={() => void onBackupDatabase()}
                >
                  <HardDriveDownload size={14} />
                  <span>Backup .db</span>
                </button>
                <button
                  type="button"
                  id="settings-restore-db"
                  className="btn btn-sm"
                  onClick={() => void onRestoreDatabase()}
                >
                  <HardDriveUpload size={14} />
                  <span>Restore .db</span>
                </button>
              </div>
            </div>

            <div className="setting-row">
              <div>
                <div className="setting-title">CSV Portability</div>
                <div className="setting-desc">
                  Import bank statements or export your entire ledger as CSV
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void onImportCsv()}
                >
                  <Upload size={14} />
                  <span>Import CSV</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void onExportCsv()}
                >
                  <Download size={14} />
                  <span>Export CSV</span>
                </button>
              </div>
            </div>

            <div className="setting-row">
              <div>
                <div className="setting-title">Sample Data & Reset</div>
                <div className="setting-desc">
                  Populate 6 months of demo data or wipe and reinitialize the database
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void onSeedSampleData()}
                >
                  <Sparkles size={14} />
                  <span>Sample Data</span>
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => setConfirmReset(true)}
                >
                  <Trash2 size={14} />
                  <span>Reset DB</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={confirmReset}
        title="Reset Local Database?"
        message="This will permanently erase all transactions, custom accounts, categories, and budgets in your local SQLite database and re-apply default starter data. Export a .db backup first if you want to keep a copy."
        confirmLabel="Reset Database"
        danger
        onCancel={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false);
          void onResetDatabase();
        }}
      />
    </div>
  );
}
