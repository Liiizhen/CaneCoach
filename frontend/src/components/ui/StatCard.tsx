import type { ReactNode } from 'react';

interface StatCardProps {
  icon: ReactNode;
  label: string;
  value: string | number;
  className?: string;
}

function getValueColor(value: string | number): string {
  const num = typeof value === 'string' ? parseFloat(value.replace(/[^0-9.]/g, '')) : value;
  if (isNaN(num)) return 'var(--color-text-primary)';
  if (num >= 80) return 'var(--color-success)';
  if (num >= 60) return 'var(--color-warning)';
  return 'var(--color-danger)';
}

export function StatCard({ icon, label, value, className = '' }: StatCardProps) {
  const color = getValueColor(value);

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
