import { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Activity, LogOut, User, ChevronDown, Settings, Menu, X } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore';
import { useSpeech } from '../../hooks/useSpeech';
import { SettingsPanel } from '../ui/SettingsPanel';

interface NavItem {
  path: string;
  label: string;
}

interface NavbarProps {
  items: NavItem[];
  role: 'trainee' | 'supervisor';
}

export function Navbar({ items, role }: NavbarProps) {
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const { speak } = useSpeech();
  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleNavClick = (label: string) => {
    speak(label);
  };

  const handleLogout = () => {
    logout();
    speak('You have been logged out');
  };

  return (
    <nav className="sticky top-0 z-40 bg-[var(--color-bg-primary)] border-b border-[var(--color-border)]" aria-label="Main navigation">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <div className="flex items-center gap-8">
            <Link to={role === 'trainee' ? '/trainee/dashboard' : '/supervisor/dashboard'} className="flex items-center gap-2 text-xl font-bold text-[var(--color-accent)]" aria-label="CaneCoach Home" data-announce="CaneCoach Home link">
              <Activity size={24} />CaneCoach
            </Link>
            <ul className="hidden md:flex items-center gap-1">
              {items.map((item) => {
                const isActive = location.pathname === item.path || location.pathname.startsWith(item.path + '/');
                return (
                  <li key={item.path}>
                    <Link
                      to={item.path}
                      onClick={() => handleNavClick(item.label)}
                      className={`px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                        isActive
                          ? 'text-black bg-[var(--color-accent)]'
                          : 'text-white hover:bg-white/10'
                      }`}
                      aria-current={isActive ? 'page' : undefined}
                      data-announce={`${item.label}${isActive ? ', current page' : ''}`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="flex items-center gap-1">
          <button
            onClick={() => setNavOpen(!navOpen)}
            className="md:hidden p-2 rounded-md text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"
            aria-label={navOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={navOpen}
            data-announce="Navigation menu button"
          >
            {navOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setMenuOpen(!menuOpen)}
              className="flex items-center gap-2 px-3 py-2 text-sm text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] rounded-md hover:bg-[var(--color-bg-tertiary)] transition-colors"
              aria-haspopup="true"
              aria-expanded={menuOpen}
              data-announce={`User menu, ${user?.full_name}`}
            >
              <div className="w-7 h-7 rounded-full bg-[var(--color-accent)] flex items-center justify-center text-xs font-bold text-white">
                {user?.full_name?.charAt(0) || 'U'}
              </div>
              <span className="hidden sm:inline">{user?.full_name}</span>
              <Badge role={role} />
              <ChevronDown size={14} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 mt-2 w-48 bg-[var(--color-bg-secondary)] border border-[var(--color-border)] rounded-lg shadow-lg py-1 z-50" role="menu">
                <Link
                  to={role === 'trainee' ? '/trainee/dashboard' : '/supervisor/dashboard'}
                  className="flex items-center gap-2 px-4 py-2 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"
                  role="menuitem"
                  onClick={() => setMenuOpen(false)}
                >
                  <User size={16} /> Profile
                </Link>
                <hr className="border-[var(--color-border)]" />
                <button
                  onClick={() => { setMenuOpen(false); setSettingsOpen(true); }}
                  className="flex items-center gap-2 w-full px-4 py-2 text-sm text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"
                  role="menuitem"
                >
                  <Settings size={16} /> Settings
                </button>
                <hr className="border-[var(--color-border)]" />
                <button
                  onClick={handleLogout}
                  className="flex items-center gap-2 w-full px-4 py-2 text-sm text-[var(--color-danger)] hover:bg-[var(--color-bg-tertiary)]"
                  role="menuitem"
                >
                  <LogOut size={16} /> Log Out
                </button>
              </div>
            )}
          </div>
          </div>
        </div>
        {navOpen && (
          <ul className="md:hidden flex flex-col gap-1 pb-3" aria-label="Mobile navigation">
            {items.map((item) => {
              const isActive = location.pathname === item.path || location.pathname.startsWith(item.path + '/');
              return (
                <li key={item.path}>
                  <Link
                    to={item.path}
                    onClick={() => { handleNavClick(item.label); setNavOpen(false); }}
                    className={`block px-3 py-2 text-sm font-medium rounded-md ${
                      isActive ? 'text-black bg-[var(--color-accent)]' : 'text-white hover:bg-white/10'
                    }`}
                    aria-current={isActive ? 'page' : undefined}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <SettingsPanel open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </nav>
  );
}

function Badge({ role }: { role: string }) {
  return (
    <span className={`text-[10px] font-bold px-1.5 py-0.5 pt-1 rounded uppercase ${
      role === 'trainee' ? 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]' : 'bg-[var(--color-accent)]/10 text-[var(--color-accent)]'
    }`}>
      {role}
    </span>
  );
}
