import type { ReactNode, HTMLAttributes } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'elevated';
  padding?: 'sm' | 'md' | 'lg' | 'none';
  children: ReactNode;
}

const paddings = { sm: 'p-3', md: 'p-4', lg: 'p-6', none: '' };

export function Card({ variant = 'default', padding = 'md', children, className = '', ...props }: CardProps) {
  return (
    <div
      className={`rounded-[var(--radius-card)] bg-[var(--color-bg-secondary)] border border-[var(--color-border)] ${paddings[padding]} ${
        variant === 'elevated' ? 'shadow-lg shadow-black/20' : ''
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
