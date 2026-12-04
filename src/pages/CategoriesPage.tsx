import { useState } from 'react';
import { Plus, Pencil, Trash2, X } from 'lucide-react';
import type {
  AppSettings,
  CategoryKind,
  CategoryWithStats,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '../types/domain';
import { formatCurrency } from '../lib/format';

interface CategoriesPageProps {
  categories: CategoryWithStats[];
  settings: AppSettings;
  onCreateCategory: (input: CreateCategoryInput) => Promise<void>;
  onUpdateCategory: (input: UpdateCategoryInput) => Promise<void>;
  onDeleteCategory: (id: number) => Promise<void>;
}

const SWATCHES = [
  '#0f766e',
  '#059669',
  '#15803d',
  '#0284c7',
  '#2563eb',
  '#4f46e5',
  '#0891b2',
  '#d97706',
  '#ea580c',
  '#dc2626',
  '#db2777',
  '#65a30d',
  '#475569',
];

export function CategoriesPage({
  categories,
  settings,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
}: CategoriesPageProps) {
  const [tab, setTab] = useState<'expense' | 'income'>('expense');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CategoryWithStats | null>(null);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CategoryKind>('expense');
  const [color, setColor] = useState(SWATCHES[0]);
  const [error, setError] = useState<string | null>(null);

  const filtered = categories.filter((c) => !c.archived && c.kind === tab);

  function openCreate() {
    setEditing(null);
    setName('');
    setKind(tab);
    setColor(tab === 'income' ? '#059669' : '#0f766e');
    setError(null);
    setModalOpen(true);
  }

  function openEdit(cat: CategoryWithStats) {
    setEditing(cat);
    setName(cat.name);
    setKind(cat.kind);
    setColor(cat.color);
    setError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Category name is required.');
      return;
    }
    try {
      if (editing) {
        await onUpdateCategory({
          id: editing.id,
          name: name.trim(),
          kind,
          color,
        });
      } else {
        await onCreateCategory({
          name: name.trim(),
          kind,
          color,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save category.');
    }
  }

  return (
    <div className="page-scroll">
      <header className="page-header">
        <div>
          <h1 className="page-title">Categories</h1>
          <p className="page-subtitle">
            Organize expense and income classifications with custom color coding
          </p>
        </div>
        <div className="header-actions">
          <div className="tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'expense'}
              className={`tab-btn${tab === 'expense' ? ' active' : ''}`}
              onClick={() => setTab('expense')}
            >
              Expenses
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'income'}
              className={`tab-btn${tab === 'income' ? ' active' : ''}`}
              onClick={() => setTab('income')}
            >
              Income
            </button>
          </div>

          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Plus size={15} />
            <span>Add Category</span>
          </button>
        </div>
      </header>

      <div className="card">
        {filtered.length === 0 ? (
          <div className="empty-state">
            <strong>No {tab} categories yet</strong>
            <p>Create a category to classify your ledger entries.</p>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Kind</th>
                  <th className="right">Entries</th>
                  <th className="right">Lifetime Volume</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((cat) => (
                  <tr key={cat.id}>
                    <td>
                      <span className="pulse-cat">
                        <span
                          className="swatch"
                          style={{ background: cat.color, width: 12, height: 12 }}
                        />
                        {cat.name}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`pill ${
                          cat.kind === 'income' ? 'pill-positive' : 'pill-neutral'
                        }`}
                      >
                        {cat.kind[0].toUpperCase() + cat.kind.slice(1)}
                      </span>
                    </td>
                    <td className="right tabular">{cat.transactionCount}</td>
                    <td className="right tabular" style={{ fontWeight: 600 }}>
                      {formatCurrency(cat.totalSpentCents, settings.currency)}
                    </td>
                    <td className="right" style={{ whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className="icon-btn"
                        aria-label={`Edit ${cat.name}`}
                        onClick={() => openEdit(cat)}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn danger"
                        aria-label={`Delete ${cat.name}`}
                        onClick={() => void onDeleteCategory(cat.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="modal-card" style={{ maxWidth: 440 }}>
            <div className="modal-header">
              <h2 className="modal-title">
                {editing ? 'Edit Category' : 'New Category'}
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
                  <span className="field-label">Category Name</span>
                  <input
                    className="input"
                    type="text"
                    placeholder="e.g., Coffee & Cafes"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    autoFocus
                  />
                </label>

                <label className="field">
                  <span className="field-label">Classification</span>
                  <select
                    className="select"
                    value={kind}
                    onChange={(e) => setKind(e.target.value as CategoryKind)}
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                </label>

                <div className="field">
                  <span className="field-label">Color Swatch</span>
                  <div className="swatch-picker">
                    {SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        className={`swatch-option${color === hex ? ' selected' : ''}`}
                        style={{ background: hex }}
                        aria-label={`Select color ${hex}`}
                        onClick={() => setColor(hex)}
                      />
                    ))}
                  </div>
                </div>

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
                  {editing ? 'Save Changes' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
