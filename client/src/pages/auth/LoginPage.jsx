import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import useAuth from '../../hooks/useAuth.js';
import useToast from '../../hooks/useToast.js';
import { extractApiError } from '../../utils/formatters.js';
import Button from '../../components/common/Button.jsx';
import { Input } from '../../components/common/FormField.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const from = location.state?.from?.pathname || '/';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const user = await login({ email, password });
      toast.success(`Welcome back, ${user.fullName}!`);
      const isBackoffice =
        user.role === 'admin' || user.role === 'manager' || user.role === 'staff';
      navigate(isBackoffice && from === '/' ? '/admin' : from, { replace: true });
    } catch (err) {
      const msg = extractApiError(err, 'Invalid email or password.');
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail, demoPassword) => {
    setEmail(demoEmail);
    setPassword(demoPassword);
    setFormError('');
  };

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-slate-900">Sign in to your account</h1>
      <p className="mt-1 text-sm text-slate-500">
        Access your saved cart, shipping addresses, and order history.
      </p>

      {formError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700"
        >
          {formError}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <Input
          id="login-email"
          label="Email address"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />

        <Input
          id="login-password"
          label="Password"
          type={showPassword ? 'text' : 'password'}
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Enter your password"
          rightElement={
            <button
              type="button"
              onClick={() => setShowPassword((s) => !s)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="cursor-pointer rounded p-1 text-slate-400 hover:text-slate-700"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
        />

        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs font-semibold text-brand-600 hover:underline">
            Forgot your password?
          </Link>
        </div>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          Sign In
        </Button>
      </form>

      {/* Demo Quick-Fill Helper for Local Evaluation */}
      <div className="mt-5 rounded-xl border border-stone-200 bg-stone-50 p-3.5">
        <p className="text-xs font-semibold text-slate-700">Demo Accounts (Click to Autofill)</p>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => fillDemo('amina@koramarket.com', 'Customer@Kora2026!')}
            className="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-stone-100"
          >
            Customer Demo
          </button>
          <button
            type="button"
            onClick={() => fillDemo('admin@koramarket.com', 'Admin@Kora2026!')}
            className="cursor-pointer rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium text-brand-700 hover:bg-brand-50"
          >
            Admin Demo
          </button>
        </div>
      </div>

      <p className="mt-5 text-center text-sm text-slate-600">
        New to KoraMarket?{' '}
        <Link to="/register" className="font-semibold text-brand-600 hover:underline">
          Create an account
        </Link>
      </p>
    </div>
  );
}
