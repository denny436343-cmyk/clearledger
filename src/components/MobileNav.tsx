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
import type { NavSection } from './Sidebar';

interface MobileNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onAddTransaction: () => void;
  resolvedTheme: 'light' | 'dark';
  onToggleTheme: () => void;
}

const MOBILE_ITEMS: Array<{
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'ledger', label: 'Ledger', icon: ListOrdered },
  { id: 'budgets', label: 'Budgets', icon: PiggyBank },
  { id: 'accounts', label: 'Accounts', icon: Landmark },
  { id: 'categories', label: 'Tags', icon: Tags },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function MobileTopBar({
  onAddTransaction,
  resolvedTheme,
  onToggleTheme,
}: Pick<MobileNavProps, 'onAddTransaction' | 'resolvedTheme' | 'onToggleTheme'>) {
  return (
    <header className="mobile-topbar">
      <div className="mobile-brand">
        <div className="brand-mark" style={{ width: 30, height: 30, fontSize: 13 }}>
          CL
        </div>
        <span className="brand-name" style={{ color: 'var(--text-primary)' }}>
          ClearLedger
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          type="button"
          className="icon-btn"
          aria-label="Toggle theme"
          onClick={onToggleTheme}
        >
          {resolvedTheme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={onAddTransaction}
        >
          <Plus size={15} />
          <span>Add</span>
        </button>
      </div>
    </header>
  );
}

export function MobileBottomNav({
  activeSection,
  onSelectSection,
}: Pick<MobileNavProps, 'activeSection' | 'onSelectSection'>) {
  return (
    <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
      {MOBILE_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            className={`mobile-nav-item${active ? ' active' : ''}`}
            aria-current={active ? 'page' : undefined}
            onClick={() => onSelectSection(item.id)}
          >
            <Icon size={19} strokeWidth={active ? 2.2 : 1.8} />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
