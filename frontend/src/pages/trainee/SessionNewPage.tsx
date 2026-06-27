import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Card } from '../../components/ui';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { createSession } from '../../lib/placeholderService';

export function SessionNewPage() {
  const navigate = useNavigate();
  const { addNotification } = useNotificationStore();
  const { speak } = useSpeech();
  const [taskType, setTaskType] = useState('hand');
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const practiceOptions = [
    {
      value: 'hand',
      title: 'Hand Roll Practice',
      subtitle: 'Close-up hand and grip alignment check',
      backendNote: 'Maps to backend task_type: hand'
    },
    {
      value: 'sweep',
      title: 'Sweep Practice',
      subtitle: 'Wide-angle cane sweep width and speed check',
      backendNote: 'Maps to backend task_type: sweep'
    }
  ];

  useEffect(() => {
    document.title = 'New Session - DONUT';
    speak('New Session page');
  }, []);

  const create = async () => {
    setLoading(true);
    setMessage('');
    try {
      const session = await createSession({ task_type: taskType });
      speak('Practice session created. Camera preview page opened.');
      addNotification({ type: 'success', message: 'Practice session created successfully' });
      navigate(`/trainee/live/${session.id}`);
    } catch (err: any) {
      setMessage(err.message || 'Failed to create session');
      speak(err.message || 'Failed to create session');
      addNotification({ type: 'error', message: err.message || 'Failed to create session' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Live Cane Practice</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">Set up a new training session with exercises</p>
      </div>

      <Card padding="lg">
        <div className="flex flex-col gap-5">
          <div>
            <p className="text-xs font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider mb-1">Session setup</p>
            <h2 className="text-2xl font-semibold text-[var(--color-text-primary)]">Choose cane practice type</h2>
            <p className="text-sm text-[var(--color-text-secondary)] mt-2">
              The current backend accepts two task types: <code className="px-1.5 py-0.5 bg-[var(--color-bg-tertiary)] rounded text-[var(--color-text-primary)] text-xs">hand</code> and <code className="px-1.5 py-0.5 bg-[var(--color-bg-tertiary)] rounded text-[var(--color-text-primary)] text-xs">sweep</code>. The UI preserves separate width and speed feedback areas for Sprint 2.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Practice type">
            {practiceOptions.map((option) => (
              <button
                key={option.value}
                className={`p-4 border-2 rounded-[var(--radius-card)] text-left transition-all ${
                  taskType === option.value
                    ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/5'
                    : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)]'
                }`}
                onClick={() => setTaskType(option.value)}
                aria-pressed={taskType === option.value}
                data-announce={`${option.title} selected`}
              >
                <strong className="block text-[var(--color-text-primary)] text-lg">{option.title}</strong>
                <span className="block text-[var(--color-text-secondary)] text-sm mt-0.5">{option.subtitle}</span>
                <small className="block text-[var(--color-text-muted)] text-sm mt-1">{option.backendNote}</small>
              </button>
            ))}
          </div>

          <label className="flex items-start gap-3 cursor-pointer group">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-[var(--color-border)] text-[var(--color-primary)] focus:ring-[var(--color-primary)] focus:ring-offset-0"
              data-announce={consent ? 'Consent unchecked' : 'Consent checked'}
            />
            <span className="text-sm text-[var(--color-text-secondary)] group-hover:text-[var(--color-text-primary)] transition-colors">
              I consent to optional validation recording if enabled later. Current Sprint 1 backend does not store video.
            </span>
          </label>

          {message && (
            <div className="p-3 bg-[var(--color-danger)]/10 border border-[var(--color-danger)]/20 rounded-[var(--radius-card)] text-sm text-[var(--color-danger)]" role="alert">
              {message}
            </div>
          )}

          <div className="flex gap-3 pt-1">
            <Button
              fullWidth
              loading={loading}
              onClick={create}
              disabled={loading}
              data-announce="Create Session button"
            >
              {loading ? 'Creating…' : 'Create Session'}
            </Button>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => navigate('/trainee/dashboard')}
              data-announce="Cancel button, Go back to dashboard"
            >
              Cancel
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}