import { useState } from 'react';
import { Plus, Pencil, Archive, ArchiveRestore, Trash2, X } from 'lucide-react';
import type {
  AccountType,
  AccountWithBalance,
  AppSettings,
  CreateAccountInput,
  UpdateAccountInput,
} from '../types/domain';
import { formatCurrency, parseAmountInputToCents } from '../lib/format';

interface AccountsPageProps {
  accounts: AccountWithBalance[];
  settings: AppSettings;
  onCreateAccount: (input: CreateAccountInput) => Promise<void>;
  onUpdateAccount: (input: UpdateAccountInput) => Promise<void>;
  onDeleteAccount: (id: number) => Promise<void>;
}

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  checking: 'Checking',
  savings: 'Savings',
  credit: 'Credit Card',
  cash: 'Cash',
  investment: 'Investment',
};

export function AccountsPage({
  accounts,
  settings,
  onCreateAccount,
  onUpdateAccount,
  onDeleteAccount,
}: AccountsPageProps) {
  const [showArchived, setShowArchived] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AccountWithBalance | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('checking');
  const [institution, setInstitution] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0.00');
  const [error, setError] = useState<string | null>(null);

  const visibleAccounts = showArchived
    ? accounts
    : accounts.filter((a) => !a.archived);

  const activeAccounts = accounts.filter((a) => !a.archived);
  const totalAssets = activeAccounts
    .filter((a) => a.balanceCents > 0)
    .reduce((s, a) => s + a.balanceCents, 0);
  const totalLiabilities = activeAccounts
    .filter((a) => a.balanceCents < 0)
    .reduce((s, a) => s + a.balanceCents, 0);
  const netWorth = totalAssets + totalLiabilities;

  function openCreate() {
    setEditing(null);
    setName('');
    setType('checking');
    setInstitution('');
    setOpeningBalance('0.00');
    setError(null);
    setModalOpen(true);
  }

  function openEdit(acc: AccountWithBalance) {
    setEditing(acc);
    setName(acc.name);
    setType(acc.type);
    setInstitution(acc.institution);
    setOpeningBalance((acc.openingBalanceCents / 100).toFixed(2));
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cents = parseAmountInputToCents(openingBalance);
    if (cents === null) {
      setError('Enter a valid opening balance.');
      return;
    }
    try {
      if (editing) {
        await onUpdateAccount({
          id: editing.id,
          name: name.trim(),
          type,
          institution: institution.trim(),
          openingBalanceCents: cents,
        });
      } else {
        await onCreateAccount({
          name: name.trim(),
          type,
          institution: institution.trim(),
          currency: settings.currency,
          openingBalanceCents: cents,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save account.');
    }
  }

  return (
    <div className="page-scroll">
      <header className="page-header">
        <div>
          <h1 className="page-title">Accounts</h1>
          <p className="page-subtitle">
            Track checking, savings, credit cards, cash, and investment balances
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn"
            onClick={() => setShowArchived((s) => !s)}
          >
            {showArchived ? 'Hide Archived' : 'Show Archived'}
          </button>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={15} />
            <span>Add Account</span>
          </button>
        </div>
      </header>

      <section
        className="kpi-grid"
        style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}
      >
        <div className="kpi-card">
          <span className="kpi-label">Total Assets</span>
          <span className="kpi-value tabular" style={{ color: 'var(--positive)' }}>
            {formatCurrency(totalAssets, settings.currency)}
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Credit & Liabilities</span>
          <span
            className="kpi-value tabular"
            style={{
              color: totalLiabilities < 0 ? 'var(--negative)' : 'var(--text-primary)',
            }}
          >
            {formatCurrency(totalLiabilities, settings.currency)}
          </span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Net Worth</span>
          <span className="kpi-value tabular">
            {formatCurrency(netWorth, settings.currency)}
          </span>
        </div>
      </section>

      <section className="cards-grid-3">
        {visibleAccounts.map((acc) => (
          <article
            key={acc.id}
            className={`account-card${acc.archived ? ' archived' : ''}`}
          >
            <div className="account-card-top">
              <div>
                <h2 className="account-name">{acc.name}</h2>
                <div className="account-inst">
                  {acc.institution || 'Local Account'}
                </div>
              </div>
              <span className="pill pill-neutral">
                {ACCOUNT_TYPE_LABELS[acc.type]}
              </span>
            </div>

            <div
              className="account-balance tabular"
              style={{
                color:
                  acc.balanceCents < 0 ? 'var(--negative)' : 'var(--text-primary)',
              }}
            >
              {formatCurrency(acc.balanceCents, acc.currency || settings.currency)}
            </div>

            <div className="account-meta">
              <span className="tabular">
                {acc.transactionCount}{' '}
                {acc.transactionCount === 1 ? 'entry' : 'entries'}
              </span>
              <div style={{ display: 'flex', gap: 2 }}>
                <button
                  type="button"
                  className="icon-btn"
                  title="Edit account"
                  onClick={() => openEdit(acc)}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  title={acc.archived ? 'Restore account' : 'Archive account'}
                  onClick={() =>
                    void onUpdateAccount({ id: acc.id, archived: !acc.archived })
                  }
                >
                  {acc.archived ? (
                    <ArchiveRestore size={14} />
                  ) : (
                    <Archive size={14} />
                  )}
                </button>
                {acc.transactionCount === 0 && (
                  <button
                    type="button"
                    className="icon-btn danger"
                    title="Delete unused account"
                    onClick={() => void onDeleteAccount(acc.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </section>

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="modal-card" style={{ maxWidth: 460 }}>
            <div className="modal-header">
              <h2 className="modal-title">
                {editing ? 'Edit Account' : 'Add Account'}
              </h2>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <label className="field">
                  <span className="field-label">Account Name</span>
                  <input
                    className="input"
                    type="text"
                    placeholder="e.g., Main Checking"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    autoFocus
                  />
                </label>

                <div className="form-grid-2">
                  <label className="field">
                    <span className="field-label">Account Type</span>
                    <select
                      className="select"
                      value={type}
                      onChange={(e) => setType(e.target.value as AccountType)}
                    >
                      {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field">
                    <span className="field-label">Opening Balance</span>
                    <input
                      className="input tabular"
                      type="number"
                      step="0.01"
                      value={openingBalance}
                      onChange={(e) => setOpeningBalance(e.target.value)}
                      required
                    />
                  </label>
                </div>

                <label className="field">
                  <span className="field-label">Institution (optional)</span>
                  <input
                    className="input"
                    type="text"
                    placeholder="e.g., Fidelity, Chase, Local Credit Union"
                    value={institution}
                    onChange={(e) => setInstitution(e.target.value)}
                  />
                </label>

                {error && (
                  <div style={{ color: 'var(--negative)', fontSize: 12.5 }}>
                    {error}
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {editing ? 'Save Changes' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
