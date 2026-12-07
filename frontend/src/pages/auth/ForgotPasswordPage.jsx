import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Info, Mail } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { AuthLayout } from '../../layouts/AuthLayout';
import { authService } from '../../services/authService';
import { extractApiError } from '../../utils/formatters';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setSubmitting(true);
    setError('');
    setResult(null);

    try {
      const response = await authService.forgotPassword(email.trim().toLowerCase());
      setResult(response);
    } catch (err) {
      setError(extractApiError(err, 'Unable to process password reset request.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Reset Password"
      subtitle="Request password recovery instructions for your RestaurantOS account."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {result && (
          <div
            className={`flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm ${
              result.status === 'pending'
                ? 'border-amber-200 bg-amber-50 text-amber-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-800'
            }`}
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">
                {result.status === 'pending' ? 'Email Reset Pending Configuration' : 'Request Received'}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed">{result.message}</p>
            </div>
          </div>
        )}

        <Input
          label="Account Email Address"
          name="email"
          type="email"
          icon={Mail}
          placeholder="you@restaurant.com"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError('');
          }}
          error={error}
          required
        />

        <Button type="submit" loading={submitting} className="w-full">
          Request Password Reset
        </Button>

        <div className="pt-2 text-center">
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-indigo-600"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Sign In
          </Link>
        </div>
      </form>
    </AuthLayout>
  );
}
