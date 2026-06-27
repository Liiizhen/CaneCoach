import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Trash2, ChevronDown } from 'lucide-react';
import { Button, Input, Textarea, Select, Card } from '../../components/ui';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { createSession } from '../../lib/placeholderService';

interface ExerciseEntry {
  id: string;
  name: string;
  sets: number;
  reps: number;
  aiFocus: string;
}

export function SessionNewPage() {
  const navigate = useNavigate();
  const { addNotification } = useNotificationStore();
  const { speak } = useSpeech();
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [type, setType] = useState('Strength Training');
  const [notes, setNotes] = useState('');
  const exerciseOptions = [
    'Back Squat', 'Front Squat', 'Overhead Press', 'Bench Press',
    'Deadlift', 'Romanian Deadlift', 'Pull-Up', 'Barbell Row',
    'Lunge', 'Hip Thrust', 'Clean', 'Snatch',
  ];
  const aiFocusOptions = [
    'Form & Technique', 'Range of Motion', 'Symmetry',
    'Tempo & Control', 'Power Output', 'Stability & Balance',
  ];
  const [exercises, setExercises] = useState<ExerciseEntry[]>([{ id: `ex-${Date.now()}`, name: 'Back Squat', sets: 3, reps: 10, aiFocus: 'Form & Technique' }]);
  const [expandedId, setExpandedId] = useState<string | null>(exercises[0]?.id ?? null);

  useEffect(() => {
    document.title = 'New Session - DONUT';
    speak('New Session page');
  }, []);

  const addExercise = () => {
    const id = `ex-${Date.now()}`;
    setExercises([...exercises, { id, name: 'Back Squat', sets: 3, reps: 10, aiFocus: 'Form & Technique' }]);
    setExpandedId(id);
  };

  const removeExercise = (id: string) => {
    setExercises(exercises.filter((e) => e.id !== id));
  };

  const updateExercise = (id: string, field: keyof ExerciseEntry, value: string | number) => {
    setExercises(exercises.map((e) => (e.id === id ? { ...e, [field]: value } : e)));
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      speak('Session name is required');
      return;
    }
    setLoading(true);
    try {
      await createSession({ name, date, type, notes, exercises: exercises.map(({ id, ...rest }) => rest) });
      addNotification({ type: 'success', message: 'Session created successfully' });
      speak('Session created successfully');
      navigate(`/trainee/record`);
    } catch {
      addNotification({ type: 'error', message: 'Failed to create session' });
      speak('Failed to create session');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold text-[var(--color-text-primary)]">Create Training Session</h1>
        <p className="text-sm text-[var(--color-text-secondary)] mt-1">Set up a new training session with exercises</p>
      </div>
      <Card padding="lg">
        <div className="flex flex-col gap-4">
          <Input label="Session Name" placeholder="e.g. Upper Body Mobility" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Select
              label="Session Type"
              options={[
                { value: '', label: 'Select type...' },
                { value: 'Strength Training', label: 'Strength Training' },
                { value: 'Technique Drill', label: 'Technique Drill' },
                { value: 'Conditioning', label: 'Conditioning' },
                { value: 'Rehabilitation', label: 'Rehabilitation' },
                { value: 'Assessment', label: 'Assessment' },
              ]}
              value={type}
              onChange={(e) => setType(e.target.value)}
            />
          </div>
          <Textarea label="Session Notes" placeholder="Any additional notes..." value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
      </Card>
      <Card padding="lg">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-[var(--color-text-secondary)] uppercase tracking-wider">EXERCISES ({exercises.length})</h2>
          <Button variant="secondary" size="sm" onClick={addExercise} data-announce="Add Exercise button"><Plus size={16} /> Add Exercise</Button>
        </div>
        {exercises.map((ex, idx) => {
          const isOpen = expandedId === ex.id;
          return (
            <div key={ex.id} className="border border-[var(--color-border)] rounded-[var(--radius-card)] mb-3 overflow-hidden">
              <button
                onClick={() => setExpandedId(isOpen ? null : ex.id)}
                className="w-full flex items-center gap-2 px-4 py-3 text-left hover:bg-[var(--color-bg-tertiary)]/50"
                data-announce={`Exercise ${idx + 1}: ${ex.name}, ${isOpen ? 'expanded' : 'collapsed'}. Click to ${isOpen ? 'collapse' : 'expand'}`}
              >
                <span className="text-xs font-medium text-[var(--color-text-muted)] shrink-0">{idx + 1}.</span>
                <span className="text-sm text-[var(--color-text-primary)] font-medium">{ex.name}</span>
                <button
                  onClick={(e) => { e.stopPropagation(); removeExercise(ex.id); }}
                  aria-label={`Remove exercise ${idx + 1}`}
                  data-announce={`Remove exercise ${idx + 1} button`}
                  className="ml-auto text-[var(--color-danger)] hover:opacity-80 p-1 shrink-0"
                >
                  <Trash2 size={16} />
                </button>
                <ChevronDown size={16} className={`text-[var(--color-text-muted)] transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
              </button>
              {isOpen && (
                <div className="border-t border-[var(--color-border)] px-4 py-4 flex flex-col gap-4">
                  <Select
                    label="Name"
                    options={exerciseOptions.map((o) => ({ value: o, label: o }))}
                    value={ex.name}
                    onChange={(e) => updateExercise(ex.id, 'name', e.target.value)}
                  />
                  <div className="grid grid-cols-3 gap-3">
                    <Input label="Sets" type="number" value={ex.sets} onChange={(e) => updateExercise(ex.id, 'sets', Number(e.target.value))} />
                    <Input label="Reps" type="number" value={ex.reps} onChange={(e) => updateExercise(ex.id, 'reps', Number(e.target.value))} />
                    <Select
                      label="AI Focus"
                      options={aiFocusOptions.map((o) => ({ value: o, label: o }))}
                      value={ex.aiFocus}
                      onChange={(e) => updateExercise(ex.id, 'aiFocus', e.target.value)}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </Card>
      <div className="flex gap-3">
        <Button fullWidth loading={loading} onClick={handleSubmit} data-announce="Create Session button">Create Session</Button>
        <Button variant="secondary" fullWidth onClick={() => navigate('/trainee/dashboard')} data-announce="Cancel button, Go back to dashboard">Cancel</Button>
      </div>
    </div>
  );
}
