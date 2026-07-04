import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';

const navItems = [
  { path: '/supervisor/dashboard', label: 'Overview' },
  { path: '/supervisor/reviews', label: 'Live Sessions' },
  { path: '/supervisor/trainees', label: 'Trainees' },
  // { path: '/supervisor/progress', label: 'Reports' },
];

export function SupervisorLayout() {
  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)]">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <Navbar items={navItems} role="supervisor" />
      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Outlet />
      </main>
    </div>
  );
}
