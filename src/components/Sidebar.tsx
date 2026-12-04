import {
  LayoutDashboard,
  ListOrdered,
  PiggyBank,
  Landmark,
  Tags,
  Settings,
  Plus,
  Sun,
  Moon,
} from 'lucide-react';

export type NavSection =
  | 'overview'
  | 'ledger'
  | 'budgets'
  | 'accounts'
  | 'categories'
  | 'settings';

interface SidebarProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onAddTransaction: () => void;
  resolvedTheme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const NAV_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'ledger', label: 'Ledger', icon: ListOrdered },
  { id: 'budgets', label: 'Budgets', icon: PiggyBank },
  { id: 'accounts', label: 'Accounts', icon: Landmark },
  { id: 'categories', label: 'Categories', icon: Tags },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeSection,
  onSelectSection,
  onAddTransaction,
  resolvedTheme,
  onToggleTheme,
}: SidebarProps) {
  return (
    <aside className="sidebar" aria-label="Primary navigation">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          CL
        </div>
        <div className="brand-text">
          <span className="brand-name">ClearLedger</span>
          <span className="brand-sub">Local SQLite Ledger</span>
        </div>
      </div>

      <button
        type="button"
        id="sidebar-new-transaction-btn"
        className="sidebar-cta"
        onClick={onAddTransaction}
      >
        <Plus size={16} strokeWidth={2.4} />
        <span>New Transaction</span>
      </button>

      <nav className="sidebar-nav">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              id={`nav-${item.id}`}
              className={`nav-item${active ? ' active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => onSelectSection(item.id)}
            >
              <Icon size={17} strokeWidth={1.9} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <button
          type="button"
          id="sidebar-theme-toggle"
          className="theme-toggle"
          onClick={onToggleTheme}
          title="Switch light or dark theme"
        >
          {resolvedTheme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          <span>{resolvedTheme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
      </div>
    </aside>
  );
}
