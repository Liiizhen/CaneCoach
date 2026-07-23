import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui';

export function NotFoundPage() {
  useEffect(() => {
    document.title = '404 Not Found - CaneCoach';
  }, []);

  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)] flex items-center justify-center p-4">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-[var(--color-accent)]">404</h1>
        <p className="text-xl text-[var(--color-text-secondary)] mt-2">Page Not Found</p>
        <p className="text-sm text-[var(--color-text-muted)] mt-2">The page you're looking for doesn't exist or has been moved.</p>
        <Link to="/login" className="inline-block mt-6">
          <Button>Go to Login</Button>
        </Link>
      </div>
    </div>
  );
}
