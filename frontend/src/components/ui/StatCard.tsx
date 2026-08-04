import type { ReactNode } from 'react';

interface StatCardProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  className?: string;
}

export function StatCard({ icon, label, value, className = '' }: StatCardProps) {
  // values here are plain counts, not 0-100 scores — no score colouring
  const color = 'var(--color-text-primary)';

  return (
    <div
      tabIndex={0}
      role="article"
      data-announce={`${label}: ${value}`}
      className={`rounded-[var(--radius-card)] bg-[var(--color-bg-secondary)] border border-[var(--color-border)] p-4 flex flex-col items-start gap-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)] ${className}`}
    >
      <div style={{ color }}>{icon}</div>
      <p className="text-2xl font-bold" style={{ color }}>{value}</p>
      <p className="text-xs font-medium text-[var(--color-text-muted)] tracking-wider">{label}</p>
    </div>
  );
}
