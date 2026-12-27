import React, { useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Sparkles, CheckCircle2, ArrowRight } from 'lucide-react';
import { useAuth, getDashboardPathForRole } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { api, extractErrorMessage } from '../../services/api';
import { FormInput } from '../../components/UI';

function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[calc(100vh-4rem)] items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 text-center">
          <Link to="/" className="inline-flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-700 via-blue-600 to-cyan-500 text-white shadow-md">
              <Sparkles className="h-5 w-5" />
            </div>
            <span className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              Event<span className="text-indigo-700 dark:text-indigo-400">Sphere</span>
            </span>
          </Link>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-slate-900 dark:text-white">{title}</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        <div className="card-elevated p-6 sm:p-8">{children}</div>
      </div>
    </div>
  );
}

export function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const from = (location.state as { from?: string })?.from;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const user = await login(email, password);
      toast.success(`Welcome back, ${user.full_name.split(' ')[0]}!`);
      navigate(from || getDashboardPathForRole(user.role), { replace: true });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="Sign in to EventSphere" subtitle="Access your tickets, dashboards, and live analytics">
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormInput label="Email Address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        <FormInput label="Password" type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Enter your password" />
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs font-semibold text-indigo-700 hover:underline dark:text-indigo-400">
            Forgot password?
          </Link>
        </div>
        <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
          {submitting ? 'Signing in...' : 'Sign In'} <ArrowRight className="h-4 w-4" />
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
        Don&apos;t have an account?{' '}
        <Link to="/register" className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400">
          Create one
        </Link>
      </p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const defaultRole = searchParams.get('role') === 'organizer' ? 'organizer' : 'attendee';

  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    confirm_password: '',
    role: defaultRole,
    organization_name: '',
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password !== form.confirm_password) {
      return toast.error('Passwords do not match');
    }
    setSubmitting(true);
    try {
      const { user } = await register(form);
      toast.success('Account created! Welcome to EventSphere.');
      navigate(getDashboardPathForRole(user.role), { replace: true });
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="Create your account" subtitle="Book tickets or host unforgettable events on EventSphere">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(['attendee', 'organizer'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setForm({ ...form, role: r })}
              className={`rounded-lg py-2 text-xs font-bold capitalize transition ${form.role === r ? 'bg-white text-indigo-700 shadow-xs dark:bg-slate-900 dark:text-indigo-400' : 'text-slate-500'}`}
            >
              {r === 'attendee' ? 'Attendee' : 'Event Organizer'}
            </button>
          ))}
        </div>

        <FormInput label="Full Name" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder="e.g. Ali Raza" />
        <FormInput label="Email Address" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" />
        <FormInput label="Phone Number" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+92 300 0000000" />
        {form.role === 'organizer' && (
          <FormInput label="Organization Name" required value={form.organization_name} onChange={(e) => setForm({ ...form, organization_name: e.target.value })} placeholder="e.g. Apex Live Events" />
        )}
        <FormInput label="Password" type="password" required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Minimum 8 characters" />
        <FormInput label="Confirm Password" type="password" required value={form.confirm_password} onChange={(e) => setForm({ ...form, confirm_password: e.target.value })} placeholder="Repeat password" />

        <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
          {submitting ? 'Creating account...' : 'Create Account'}
        </button>
      </form>
      <p className="mt-5 text-center text-sm text-slate-500 dark:text-slate-400">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-indigo-700 hover:underline dark:text-indigo-400">Sign in</Link>
      </p>
    </AuthShell>
  );
}

export function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [devUrl, setDevUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setSent(true);
      setDevUrl(data.data?.dev_reset_url || null);
      toast.success(data.message);
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="Reset your password" subtitle="We'll send a secure reset link to your email">
      {sent ? (
        <div className="space-y-4 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
          <p className="text-sm text-slate-600 dark:text-slate-300">If an account exists for <strong>{email}</strong>, a password reset link has been sent.</p>
          {devUrl && (
            <div className="rounded-xl bg-amber-50 p-3 text-left text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
              <p className="font-bold">Development Email Preview Link:</p>
              <a href={devUrl} className="mt-1 block break-all underline">{devUrl}</a>
            </div>
          )}
          <Link to="/login" className="btn-primary w-full">Back to Login</Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormInput label="Email Address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
          <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
            {submitting ? 'Sending...' : 'Send Reset Link'}
          </button>
          <p className="text-center text-xs"><Link to="/login" className="text-indigo-700 hover:underline dark:text-indigo-400">Back to Sign In</Link></p>
        </form>
      )}
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return toast.error('Passwords do not match');
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/reset-password', { token, password, confirm_password: confirm });
      toast.success(data.message);
      navigate('/login');
    } catch (err) {
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell title="Set a new password" subtitle="Choose a strong password for your account">
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormInput label="New Password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
        <FormInput label="Confirm New Password" type="password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <button type="submit" disabled={submitting || !token} className="btn-primary w-full py-3">
          {submitting ? 'Resetting...' : 'Reset Password'}
        </button>
      </form>
    </AuthShell>
  );
}

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [msg, setMsg] = useState('Verifying your email...');

  React.useEffect(() => {
    if (!token) {
      setStatus('error');
      setMsg('Verification token missing.');
      return;
    }
    api.post('/auth/verify-email', { token })
      .then(({ data }) => { setStatus('ok'); setMsg(data.message); })
      .catch((err) => { setStatus('error'); setMsg(extractErrorMessage(err)); });
  }, [token]);

  return (
    <AuthShell title="Email Verification" subtitle="EventSphere account verification">
      <div className="space-y-4 text-center">
        <p className={`text-sm font-semibold ${status === 'ok' ? 'text-emerald-600' : status === 'error' ? 'text-red-600' : 'text-slate-500'}`}>{msg}</p>
        <Link to="/login" className="btn-primary w-full">Continue to Sign In</Link>
      </div>
    </AuthShell>
  );
}
