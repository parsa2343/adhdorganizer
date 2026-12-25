import {
  Anchor,
  BookOpen,
  CalendarClock,
  Compass,
  GanttChart,
  HardDriveDownload,
  HeartHandshake,
  Moon,
  Sun,
} from 'lucide-react';
import type { NavTab, ThemeMode } from '../types';

interface TopNavProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  gentleMode: boolean;
  onOpenOverwhelm: () => void;
  onOpenBackup: () => void;
  showBackupDot: boolean;
}

const TABS: { id: NavTab; label: string; icon: typeof Compass }[] = [
  { id: 'now', label: 'Right Now', icon: Compass },
  { id: 'chart', label: 'Global Chart', icon: GanttChart },
  { id: 'schedule', label: 'Schedule', icon: CalendarClock },
  { id: 'classes', label: 'Classes', icon: BookOpen },
];

export function TopNav({
  activeTab,
  onTabChange,
  theme,
  onToggleTheme,
  gentleMode,
  onOpenOverwhelm,
  onOpenBackup,
  showBackupDot,
}: TopNavProps) {
  return (
    <header className="top-nav">
      <div className="top-nav-inner">
        <button
          type="button"
          className="brand"
          onClick={() => onTabChange('now')}
          aria-label="Anchor home"
        >
          <span className="brand-mark" aria-hidden="true">
            <Anchor size={16} strokeWidth={2} />
          </span>
          <span>Anchor</span>
        </button>

        <nav className="nav-tabs" aria-label="Main navigation">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              id={`nav-tab-${id}`}
              className={`nav-tab ${activeTab === id ? 'active' : ''}`}
              onClick={() => onTabChange(id)}
              aria-current={activeTab === id ? 'page' : undefined}
            >
              <Icon size={15} strokeWidth={1.9} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="nav-utilities">
          <button
            type="button"
            id="btn-overwhelm-reset"
            className="btn-calm-reset"
            onClick={onOpenOverwhelm}
            title="Calm reset tools and Gentle Mode"
          >
            <HeartHandshake size={14} strokeWidth={1.9} aria-hidden="true" />
            <span>{gentleMode ? 'Gentle Mode On' : 'Overwhelmed?'}</span>
          </button>

          <button
            type="button"
            id="btn-open-backup"
            className="btn btn-icon"
            onClick={onOpenBackup}
            title="Local storage & JSON backup"
            aria-label="Open backup and storage settings"
            style={{ position: 'relative' }}
          >
            <HardDriveDownload size={16} strokeWidth={1.8} />
            {showBackupDot && (
              <span
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'var(--warm)',
                }}
              />
            )}
          </button>

          <button
            type="button"
            id="btn-toggle-theme"
            className="btn btn-icon"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'Switch to warm light mode' : 'Switch to calm dark mode'}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {theme === 'dark' ? (
              <Sun size={16} strokeWidth={1.8} />
            ) : (
              <Moon size={16} strokeWidth={1.8} />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
