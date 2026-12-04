import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, KeyRound, MailCheck } from 'lucide-react';
import { forgotPasswordRequest } from '../../services/authService.js';
import useToast from '../../hooks/useToast.js';
import { extractApiError } from '../../utils/formatters.js';
import Button from '../../components/common/Button.jsx';
import { Input } from '../../components/common/FormField.jsx';

export default function ForgotPasswordPage() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const data = await forgotPasswordRequest(email);
      setResult(data || { issued: true });
      toast.success('Reset request processed.');
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to request password reset.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <Link
        to="/login"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-600"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Sign In
      </Link>

      <h1 className="mt-3 font-display text-2xl font-bold text-slate-900">Reset your password</h1>
      <p className="mt-1 text-sm text-slate-500">
        Enter your account email and we will generate a time-limited reset token.
      </p>

      {result ? (
        <div className="mt-5 space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
          <div className="flex items-start gap-2.5">
            <MailCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
            <div>
              <p className="font-bold">Password reset request received</p>
              <p className="mt-1 text-emerald-800">
                If an active account exists for <strong>{email}</strong>, password recovery instructions have been issued.
              </p>
            </div>
          </div>

          {result.resetToken && (
            <div className="rounded-xl border border-emerald-300 bg-white p-3 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Demo Environment Token Preview
              </p>
              <p className="break-all font-mono text-[11px] text-slate-800">{result.resetToken}</p>
              <Link
                to={`/reset-password?token=${encodeURIComponent(result.resetToken)}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-brand-500 px-3 text-xs font-semibold text-white hover:bg-brand-600"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                Continue to Reset Password
              </Link>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <Input
            id="forgot-email"
            label="Email address"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />

          <Button type="submit" size="lg" loading={submitting} className="w-full">
            Request Reset Token
          </Button>
        </form>
      )}
    </div>
  );
}
