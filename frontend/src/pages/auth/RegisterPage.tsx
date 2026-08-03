import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Input, RadioGroup, Card } from '../../components/ui';
// import { useAuthStore } from '../../stores/authStore';
import { useNotificationStore } from '../../stores/notificationStore';
import { useSpeech } from '../../hooks/useSpeech';
import { register as placeholderRegister } from '../../lib/placeholderService';

const schema = z.object({
  name: z.string().min(1, 'Full name is required'),
  email: z.string().email('Please enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['trainee', 'supervisor']),
  inviteCode: z.string().optional(),
}).refine((d) => d.role !== 'supervisor' || (d.inviteCode && d.inviteCode.trim().length > 0), {
  message: 'Supervisor accounts need an invite code',
  path: ['inviteCode'],
});

type FormData = z.infer<typeof schema>;

export function RegisterPage() {
  const navigate = useNavigate();
  // const { setAuth } = useAuthStore();
  const { addNotification } = useNotificationStore();
  const { speak } = useSpeech();
  const [loading, setLoading] = useState(false);
  const [speakingErrors, setSpeakingErrors] = useState<Set<string>>(new Set());

  const { register, handleSubmit, setValue, watch, formState: { errors } } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', password: '', role: 'trainee', inviteCode: '' },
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
    document.title = 'Register - CaneCoach';
  }, []);

  const onSubmit = async (data: FormData) => {
    setLoading(true);
    try {
      await placeholderRegister(data.name, data.email, data.password, data.role, data.inviteCode);
      // const result = await placeholderRegister(data.name, data.email, data.password, data.role);
      // setAuth(result.user, result.token);
      speak('Account created successfully');
      addNotification({ type: 'success', message: 'Account created successfully' });
      // prefill the login form with what was just registered (never the password —
      // router history state is readable by anything running on the page)
      navigate('/login', { state: { email: data.email, role: data.role } });
    } catch (error: any) {
      if (error.response) {
        const msg = 'Registration failed. Please try again.\n' + error.response.data.detail;
        speak(msg);
        addNotification({ type: 'error', message: msg });
      } else {
        const msg = 'Registration failed. Please try again.';
        speak(msg);
        addNotification({ type: 'error', message: msg });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--color-bg-primary)] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <h1 className="text-4xl font-bold text-[var(--color-accent)]">CaneCoach</h1>
          <p className="text-sm text-[var(--color-text-secondary)] mt-1">Dynamic Online Neural-based Observation & Training</p>
        </div>
        <Card padding="lg">
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4" noValidate>
            <Input
              label="Full Name"
              placeholder="Your full name"
              {...register('name')}
              error={errors.name?.message}
              onBlur={() => handleBlur('name')}
            />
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
              placeholder="At least 8 characters"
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
            {role === 'supervisor' && (
              <Input
                label="Supervisor Invite Code"
                placeholder="Provided by your organisation"
                {...register('inviteCode')}
                error={errors.inviteCode?.message}
              />
            )}
            <Button type="submit" fullWidth loading={loading} data-announce="Create Account button">Create Account</Button>
            <p className="text-center text-sm text-[var(--color-text-muted)]">
              Already have an account?{' '}
               <Link to="/login" className="text-[var(--color-accent)] hover:text-[var(--color-accent-hover)]" data-announce="Log In link, Go to login page">Log In</Link>
            </p>
          </form>
        </Card>
        <div className="flex justify-center mt-4">
          <Button variant="secondary" onClick={() => { setValue('role', 'trainee'); navigate('/login'); }} data-announce="Demo Trainee button, Navigate to login page with demo account">
            Demo Trainee
          </Button>
        </div>
      </div>
    </div>
  );
}
