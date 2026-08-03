export function getTaskLabel(taskType?: string): string {
    const labels: Record<string, string> = {
        hand: 'Hand Roll Practice',
        sweep: 'Sweep Width / Speed Practice'
    };
    if (!taskType) return 'Unknown';
    return labels[taskType] || taskType || 'Unknown';
}

export function getUploadTaskLabel(taskType?: string): string {
    const labels: Record<string, string> = {
        hand: 'Hand Roll Practice',
        sweep: 'Sweep Width / Speed Practice'
    };
    if (!taskType) return 'Unknown';
    return labels[taskType] || taskType || 'Unknown';
}

export function getStatusLabel(status: string): string {
    const labels: Record<string, string> = {
        'active': 'Active',
        'ended': 'Ended',
        'pending': 'Pending',
        'streaming': 'Live',
        'live': 'Live',
        'disconnected': 'Disconnected',
        'not started': 'Not Started',
        'completed': 'Completed',
        'reviewed': 'Reviewed'
    };
    return labels[status] || status || 'Unknown';
}

export function getStatusTone(status: string): 'success' | 'warning' | 'neutral' | 'info' | 'danger' {
    const tones: Record<string, 'success' | 'warning' | 'neutral' | 'info' | 'danger'> = {
        'live': 'success',
        'active': 'success',
        'ended': 'neutral',
        'pending': 'warning',
        'streaming': 'success',
        'not started': 'neutral',
        'completed': 'success',
        'reviewed': 'success'
    };
    return tones[status] || 'neutral';
}

export function getStatusBadgeVariant(status: string): 'success' | 'warning' | 'danger' | 'info' {
    const variants: Record<string, 'success' | 'warning' | 'danger' | 'info'> = {
        'live': 'success',
        'active': 'success',
        'ended': 'info',
        'pending': 'warning',
        'streaming': 'success',
        'not started': 'info',
        'completed': 'success',
        'reviewed': 'success'
    };
    return variants[status] || 'info';
}

export function getStatusIcon(status: string): 'check' | 'clock' {
    const icons: Record<string, 'check' | 'clock'> = {
        'active': 'clock',
        'ended': 'check',
        'pending': 'clock',
        'streaming': 'check',
        'not started': 'clock',
        'completed': 'check',
        'reviewed': 'check'
    };
    return icons[status] || 'clock';
}

export function formatDate(dateString?: string): string {
    if (!dateString) return 'No date';
    try {
        return new Date(dateString).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    } catch {
        return 'Invalid date';
    }
}

export function formatTime(dateString?: string): string {
    if (!dateString) return '';
    try {
        return new Date(dateString).toLocaleTimeString('en-US', {
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return '';
    }
}

export function formatDateTime(dateString?: string): string {
    if (!dateString) return 'No date';
    try {
        return new Date(dateString).toLocaleString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch {
        return 'Invalid date';
    }
}

export function getSessionDisplayName(session: any): string {
    return getTaskLabel(session.task_type);
}

export function isSessionCompleted(status: string): boolean {
    return status === 'ended' || status === 'completed' || status === 'reviewed';
}

export function isSessionActive(status: string): boolean {
    return status === 'active' || status === 'streaming';
}

export function scoreColor(s: number) {
  if (s >= 85) return 'var(--color-success)';
  if (s >= 75) return 'var(--color-warning)';
  return 'var(--color-danger)';
}