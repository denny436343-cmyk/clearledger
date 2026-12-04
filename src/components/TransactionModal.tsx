import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  AccountWithBalance,
  CategoryWithStats,
  CreateTransactionInput,
  TransactionStatus,
  TransactionType,
  TransactionWithRelations,
  UpdateTransactionInput,
} from '../types/domain';
import { getTodayIso, parseAmountInputToCents } from '../lib/format';

interface TransactionModalProps {
  open: boolean;
  editing: TransactionWithRelations | null;
  accounts: AccountWithBalance[];
  categories: CategoryWithStats[];
  defaultAccountId: number | null;
  onClose: () => void;
  onSave: (
    payload: CreateTransactionInput | UpdateTransactionInput,
    isEdit: boolean,
  ) => Promise<void>;
}

export function TransactionModal({
  open,
  editing,
  accounts,
  categories,
  defaultAccountId,
  onClose,
  onSave,
}: TransactionModalProps) {
  const activeAccounts = accounts.filter((a) => !a.archived);
  const [type, setType] = useState<TransactionType>('expense');
  const [date, setDate] = useState(getTodayIso());
  const [payee, setPayee] = useState('');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState<number>(0);
  const [transferAccountId, setTransferAccountId] = useState<number>(0);
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [status, setStatus] = useState<TransactionStatus>('cleared');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setType(editing.type);
      setDate(editing.date);
      setPayee(editing.payee);
      setAmount((editing.amountCents / 100).toFixed(2));
      setAccountId(editing.accountId);
      setTransferAccountId(editing.transferAccountId ?? 0);
      setCategoryId(editing.categoryId ?? '');
      setStatus(editing.status);
      setNotes(editing.notes);
    } else {
      const initialAcc =
        activeAccounts.find((a) => a.id === defaultAccountId)?.id ??
        activeAccounts[0]?.id ??
        0;
      const altAcc =
        activeAccounts.find((a) => a.id !== initialAcc)?.id ?? initialAcc;
      setType('expense');
      setDate(getTodayIso());
      setPayee('');
      setAmount('');
      setAccountId(initialAcc);
      setTransferAccountId(altAcc);
      setCategoryId('');
      setStatus('cleared');
      setNotes('');
    }
  }, [open, editing, defaultAccountId, accounts.length]);

  if (!open) return null;

  const filteredCategories = categories.filter(
    (c) => !c.archived && (type === 'income' ? c.kind === 'income' : c.kind === 'expense'),
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const amountCents = parseAmountInputToCents(amount);
    if (!amountCents || amountCents <= 0) {
      setError('Enter a valid amount greater than zero.');
      return;
    }
    if (!payee.trim()) {
      setError('Payee or description is required.');
      return;
    }
    if (!accountId) {
      setError('Select an account.');
      return;
    }
    if (type === 'transfer' && (!transferAccountId || transferAccountId === accountId)) {
      setError('Choose a different destination account for transfers.');
      return;
    }

    setSubmitting(true);
    try {
      const base: CreateTransactionInput = {
        accountId,
        categoryId: type === 'transfer' ? null : categoryId === '' ? null : Number(categoryId),
        type,
        amountCents,
        date,
        payee: payee.trim(),
        notes: notes.trim(),
        status,
        transferAccountId: type === 'transfer' ? transferAccountId : null,
      };
      if (editing) {
        await onSave({ ...base, id: editing.id }, true);
      } else {
        await onSave(base, false);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save transaction.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h2 id="tx-modal-title" className="modal-title">
            {editing ? 'Edit Transaction' : 'New Transaction'}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body">
            <div className="type-segment" role="group" aria-label="Transaction type">
              {(['expense', 'income', 'transfer'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={type === t ? 'active' : ''}
                  onClick={() => {
                    setType(t);
                    setCategoryId('');
                  }}
                >
                  {t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span className="field-label">Amount</span>
                <input
                  id="tx-amount"
                  className="input tabular"
                  type="number"
                  step="0.01"
                  min="0.01"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  autoFocus
                />
              </label>

              <label className="field">
                <span className="field-label">Date</span>
                <input
                  id="tx-date"
                  className="input tabular"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                />
              </label>
            </div>

            <label className="field">
              <span className="field-label">Payee / Description</span>
              <input
                id="tx-payee"
                className="input"
                type="text"
                placeholder={
                  type === 'income'
                    ? 'e.g., Acme Corp Payroll'
                    : type === 'transfer'
                      ? 'e.g., Monthly Savings Transfer'
                      : 'e.g., Whole Foods Market'
                }
                value={payee}
                onChange={(e) => setPayee(e.target.value)}
                required
              />
            </label>

            <div className="form-grid-2">
              <label className="field">
                <span className="field-label">
                  {type === 'transfer' ? 'From Account' : 'Account'}
                </span>
                <select
                  id="tx-account"
                  className="select"
                  value={accountId}
                  onChange={(e) => setAccountId(Number(e.target.value))}
                >
                  {activeAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name}
                    </option>
                  ))}
                </select>
              </label>

              {type === 'transfer' ? (
                <label className="field">
                  <span className="field-label">To Account</span>
                  <select
                    id="tx-transfer-account"
                    className="select"
                    value={transferAccountId}
                    onChange={(e) => setTransferAccountId(Number(e.target.value))}
                  >
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="field">
                  <span className="field-label">Category</span>
                  <select
                    id="tx-category"
                    className="select"
                    value={categoryId}
                    onChange={(e) =>
                      setCategoryId(e.target.value === '' ? '' : Number(e.target.value))
                    }
                  >
                    <option value="">Uncategorized</option>
                    {filteredCategories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>

            <div className="form-grid-2">
              <label className="field">
                <span className="field-label">Status</span>
                <select
                  id="tx-status"
                  className="select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TransactionStatus)}
                >
                  <option value="cleared">Cleared</option>
                  <option value="pending">Pending</option>
                </select>
              </label>
              <div />
            </div>

            <label className="field">
              <span className="field-label">Notes (optional)</span>
              <textarea
                id="tx-notes"
                className="textarea"
                placeholder="Add memo, receipt reference, or split details..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>

            {error && (
              <div
                style={{
                  color: 'var(--negative)',
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                {error}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              id="tx-save-btn"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? 'Saving...' : editing ? 'Save Changes' : 'Add Transaction'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
