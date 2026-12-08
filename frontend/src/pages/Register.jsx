import { browserTimeZone } from '../lib/timezone';
import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { supabase } from '../lib/supabase';
import { getErrorMessage } from '../lib/errors';
import { fetchProfile } from '../data/profile';
import AuthLayout from '../components/AuthLayout';
import AuthField from '../components/auth/AuthField';
import PasswordInput from '../components/auth/PasswordInput';
import PasswordStrength from '../components/auth/PasswordStrength';
import CheckInbox from '../components/auth/CheckInbox';
import Turnstile from '../components/Turnstile';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import './Auth.css';

export default function Register() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [pendingEmail, setPendingEmail] = useState('');
  const [resending, setResending] = useState(false);
  const captchaSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaKey, setCaptchaKey] = useState(0);
  const { login } = useAuth();
  const navigate = useNavigate();
  const formRef = useRef(null);
  const firstInputRef = useRef(null);

  useEffect(() => {
    if (error && formRef.current) {
      const firstInvalid = formRef.current.querySelector('[aria-invalid="true"]');
      (firstInvalid || firstInputRef.current)?.focus();
    }
  }, [error]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const { data, error: err } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName.trim() || undefined, displayName: displayName.trim() || undefined, timezone: browserTimeZone() },
          captchaToken: captchaToken || undefined,
        },
      });
      if (err) throw new Error(getErrorMessage(err, 'Sign up failed'));
      if (!data.user) throw new Error('Sign up failed');
      if (!data.session?.access_token) {
        setPendingEmail(email.trim());
        return;
      }
      const profile = await fetchProfile(data.user.id).catch(() => null);
      const loggedIn = await login({
        id: data.user.id,
        email: data.user.email ?? profile?.email ?? email.trim(),
        displayName: profile?.display_name ?? displayName.trim() ?? '',
        timezone: profile?.timezone ?? browserTimeZone(),
        storedTimezone: profile?.timezone ?? null,
        createdAt: profile?.created_at ?? data.user.created_at,
      });
      if (!loggedIn) {
        setError('Account created but no session was issued. Please sign in.');
        return;
      }
      setTimeout(() => navigate('/', { replace: true }), 50);
    } catch (err) {
      const msg = getErrorMessage(err, 'Registration failed');
      setError(msg.toLowerCase().includes('captcha') ? 'Please complete the security check and try again.' : msg);
      setCaptchaToken('');
      setCaptchaKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  }

  /** Resend the sign-up confirmation email; the card owns the countdown. */
  async function resendConfirmation() {
    setResending(true);
    try {
      const { error: err } = await supabase.auth.resend({ type: 'signup', email: pendingEmail });
      if (err) throw err;
      return undefined;
    } catch (err) {
      return { error: getErrorMessage(err, 'Could not resend the email') };
    } finally {
      setResending(false);
    }
  }

  if (pendingEmail) {
    return (
      <AuthLayout variant="card">
        <CheckInbox email={pendingEmail} onResend={resendConfirmation} busy={resending} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Free to start. No credit card."
      footer={
        <>
          Already have an account? <Link to="/login">Sign in</Link>
        </>
      }
    >
      <form
        ref={formRef}
        onSubmit={handleSubmit}
        aria-describedby={error ? 'register-error' : undefined}
        noValidate
      >
        {error && (
          <div id="register-error" className="auth-error" role="alert" aria-live="assertive">
            {error}
          </div>
        )}
        <AuthField id="register-display-name" label="Name" hint="Optional — how your name appears on shares.">
          <Input
            ref={firstInputRef}
            id="register-display-name"
            type="text"
            inputSize="lg"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            autoComplete="name"
          />
        </AuthField>
        <AuthField id="register-email" label="Email" error={error || undefined}>
          <Input
            id="register-email"
            type="email"
            inputSize="lg"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            invalid={!!error}
            aria-describedby={error ? 'register-error' : undefined}
          />
        </AuthField>
        <AuthField id="register-password" label="Password">
          <PasswordInput
            id="register-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
            minLength={8}
            invalid={!!error}
          />
          <PasswordStrength password={password} />
        </AuthField>
        <Turnstile key={captchaKey} siteKey={captchaSiteKey} onToken={setCaptchaToken} />
        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={submitting || (captchaSiteKey && !captchaToken)}
          aria-busy={submitting}
        >
          {submitting ? 'Creating account…' : 'Create account'}
        </Button>
        <p className="auth-fineprint">
          By creating an account you agree to the Terms and Privacy policy.
        </p>
      </form>
    </AuthLayout>
  );
}
