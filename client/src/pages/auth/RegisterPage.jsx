import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import useAuth from '../../hooks/useAuth.js';
import useToast from '../../hooks/useToast.js';
import { extractApiError } from '../../utils/formatters.js';
import Button from '../../components/common/Button.jsx';
import { Input } from '../../components/common/FormField.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (name === 'confirmPassword' || name === 'password') {
      setConfirmError('');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.password !== form.confirmPassword) {
      setConfirmError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await register({
        fullName: form.fullName,
        email: form.email,
        phone: form.phone || undefined,
        password: form.password,
      });
      toast.success(`Welcome to KoraMarket, ${user.fullName}!`);
      navigate('/');
    } catch (err) {
      toast.error(extractApiError(err, 'Could not create account.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <h1 className="font-display text-2xl font-bold text-slate-900">Create your account</h1>
      <p className="mt-1 text-sm text-slate-500">
        Join KoraMarket for faster checkout, order tracking, and saved addresses.
      </p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
        <Input
          id="reg-name"
          name="fullName"
          label="Full Name"
          type="text"
          required
          minLength={2}
          value={form.fullName}
          onChange={handleChange}
          placeholder="Alex Rivera"
        />

        <Input
          id="reg-email"
          name="email"
          label="Email Address"
          type="email"
          required
          autoComplete="email"
          value={form.email}
          onChange={handleChange}
          placeholder="alex@example.com"
        />

        <Input
          id="reg-phone"
          name="phone"
          label="Phone Number (optional)"
          type="tel"
          value={form.phone}
          onChange={handleChange}
          placeholder="+1-555-0199"
        />

        <Input
          id="reg-password"
          name="password"
          label="Password"
          type={showPassword ? 'text' : 'password'}
          required
          minLength={8}
          autoComplete="new-password"
          value={form.password}
          onChange={handleChange}
          placeholder="At least 8 characters"
          hint="Include uppercase, lowercase, and at least one number."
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

        <Input
          id="reg-confirm"
          name="confirmPassword"
          label="Confirm Password"
          type={showPassword ? 'text' : 'password'}
          required
          minLength={8}
          autoComplete="new-password"
          value={form.confirmPassword}
          error={confirmError}
          onChange={handleChange}
          placeholder="Re-enter your password"
        />

        <Button type="submit" size="lg" loading={submitting} className="mt-1 w-full">
          Create Account
        </Button>
      </form>

      <p className="mt-5 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-brand-600 hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
