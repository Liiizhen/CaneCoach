import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';

const navItems = [
  { path: '/trainee/dashboard', label: 'Dashboard' },
  { path: '/trainee/session/new', label: 'Start Practice' },
  { path: '/trainee/sessions', label: 'Sessions' },
  // { path: '/trainee/record', label: 'Record/Upload' },
  // { path: '/trainee/progress', label: 'My Progress' },
];

export function TraineeLayout() {
  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)]">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <Navbar items={navItems} role="trainee" />
      <main id="main-content" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <Outlet />
      </main>
    </div>
  );
}
