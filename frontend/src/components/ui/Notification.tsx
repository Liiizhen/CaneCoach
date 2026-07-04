import { CheckCircle, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';
import { useNotificationStore } from '../../stores/notificationStore';

const icons = {
  success: <CheckCircle size={18} className="text-[var(--color-success)]" />,
  error: <AlertCircle size={18} className="text-[var(--color-danger)]" />,
  warning: <AlertTriangle size={18} className="text-[var(--color-warning)]" />,
  info: <Info size={18} className="text-[var(--color-accent)]" />,
};

export function NotificationContainer() {
  const { notifications, removeNotification } = useNotificationStore();

  if (notifications.length === 0) return null;

  return (
    <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm" aria-live="polite" role="status">
      {notifications.map((n) => (
        <div
          key={n.id}
          className={`flex items-start gap-3 p-4 rounded-[var(--radius-card)] border shadow-lg bg-[var(--color-bg-secondary)] ${
            n.type === 'error' ? 'border-[var(--color-danger)]/30' :
            n.type === 'success' ? 'border-[var(--color-success)]/30' :
            n.type === 'warning' ? 'border-[var(--color-warning)]/30' :
            'border-[var(--color-accent)]/30'
          }`}
          role={n.type === 'error' ? 'alert' : 'status'}
        >
          {icons[n.type]}
          <p className="flex-1 text-sm text-[var(--color-text-primary)]">{n.message}</p>
          <button onClick={() => removeNotification(n.id)} aria-label="Dismiss notification" className="text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
}
