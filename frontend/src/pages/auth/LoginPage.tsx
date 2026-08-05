import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Input, RadioGroup, Card } from '../../components/ui';
import { useAuthStore } from '../../stores/authStore';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { login } from '../../lib/placeholderService';

const schema = z.object({
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  role: z.enum(['trainee', 'supervisor']),
});

type FormData = z.infer<typeof schema>;

export function LoginPage() {
  const navigate = useNavigate();
  const { setAuth } = useAuthStore();
  const { addNotification } = useNotificationStore();
  const { speak } = useSpeech();
  const [loading, setLoading] = useState(false);
  const [speakingErrors, setSpeakingErrors] = useState<Set<string>>(new Set());

  const location = useLocation();
  const prefill = (location.state as any) || {};
  const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: prefill.email ?? '',
      password: prefill.password ?? '',
      role: prefill.role ?? 'trainee',
    },
  });

  const role = watch('role');

  const handleBlur = (field: keyof FormData) => {
    const error = errors[field];
    if (error?.message && !speakingErrors.has(field)) {
      speak(error.message);
      setSpeakingErrors(prev => new Set(prev).add(field));
    }
  };

  useEffect(() => {
    document.title = 'Log In - CaneCoach';
  }, []);

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      const result = await login(data.email, data.password, data.role);
      if (result.user.role !== data.role) {
        // logging in "as a trainee" must not silently open a supervisor
        // account (or vice versa) — the selector is a statement of intent
        const msg = `This is a ${result.user.role} account. Switch the role selector to ${result.user.role} to log in.`;
        speak(msg);
        addNotification({ type: 'error', message: msg });
        return;
      }
      setAuth(result.user, result.token);
      const msg = `Welcome back, ${result.user.full_name || data.email}`;
      // speak(msg);
      addNotification({ type: 'success', message: msg });
      const dest = result.user.role === 'supervisor' ? '/supervisor/dashboard' : '/trainee/dashboard';
      navigate(dest);
    } catch (error: any) {
      if (error.response) {
        const msg = 'Login failed. Please check your credentials.\n' + error.response.data.detail;
        speak(msg);
        addNotification({ type: 'error', message: msg });
      } else {
        const msg = 'Login failed. Please check your credentials.';
        speak(msg);
        addNotification({ type: 'error', message: msg });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDemo = (role: 'trainee' | 'supervisor') => {
    setValue('email', role === 'trainee' ? 'trainee@example.com' : 'supervisor@example.com');
    setValue('password', 'password');
    setValue('role', role);
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)] flex items-center justify-center p-4">
      <div className="w-full max-w-md" aria-live="polite">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-[var(--color-accent)]">CaneCoach</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">Dynamic Online Neural-based Observation & Training</p>
        </div>
        <Card padding="lg">
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <Input
              label="Email Address"
              type="email"
              placeholder="you@example.com"
              {...register('email')}
              error={errors.email?.message}
              onBlur={() => handleBlur('email')}
            />
            <Input
              label="Password"
              type="password"
              placeholder="Enter your password"
              {...register('password')}
              error={errors.password?.message}
              onBlur={() => handleBlur('password')}
            />
            <RadioGroup
              name="role"
              label="Account Role"
              options={[
                { value: 'trainee', label: 'Trainee' },
                { value: 'supervisor', label: 'Supervisor' },
              ]}
              value={role}
              onChange={(v) => setValue('role', v as 'trainee' | 'supervisor')}
            />
            <Button type="submit" fullWidth loading={loading} data-announce="Log In to CaneCoach button">Log In to CaneCoach</Button>
            <p className="text-center text-sm text-[var(--color-text-muted)]">
              Don't have an account?{' '}
               <Link to="/register" className="text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]" data-announce="Register link, Go to registration page">Register</Link>
            </p>
          </form>
        </Card>
        <div className="flex gap-3 mt-4">
          <Button variant="secondary" fullWidth onClick={() => handleDemo('trainee')} data-announce="Demo Trainee button, Auto fill trainee credentials">Demo Trainee</Button>
          <Button variant="secondary" fullWidth onClick={() => handleDemo('supervisor')} data-announce="Demo Supervisor button, Auto fill supervisor credentials">Demo Supervisor</Button>
        </div>
        <p className="text-center text-xs text-[var(--color-text-muted)] mt-6">
          Accessibility-first interface · Keyboard navigable · Screen reader compatible
        </p>
      </div>
    </div>
  );
}
