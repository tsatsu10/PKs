import { useState, type FormEvent } from 'react';
import Turnstile from '../../../components/Turnstile';
import TimezoneSuggestion from '../../../components/TimezoneSuggestion';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import { useToast } from '../../../components/ui/Toaster';
import { useAuth } from '../../../context/AuthContext';
import { supabase } from '../../../lib/supabase';
import { getErrorMessage } from '../../../lib/errors';
import { browserTimeZone } from '../../../lib/timezone';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';
import '../../../components/ui/Input.css';
import '../../../components/ui/Field.css';

type ProfileUser = { id: string; email?: string; displayName?: string | null; timezone?: string | null; storedTimezone?: string | null };
type ProfileAuth = { user: ProfileUser | null; refreshUser: () => Promise<unknown>; profileLoaded: boolean };

/** Account (display name, timezone) and Change password. */
export default function ProfileSection() {
  const { user, refreshUser, profileLoaded } = useAuth() as ProfileAuth;
  const { addToast } = useToast();
  const [profileDisplayName, setProfileDisplayName] = useState('');
  const [profileTimezone, setProfileTimezone] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const captchaSiteKey: string = import.meta.env.VITE_TURNSTILE_SITE_KEY || '';
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaKey, setCaptchaKey] = useState(0);

  // Fill the profile form once per user, and again when the stored profile
  // arrives, never on other user-object changes (a refocus re-verify would
  // otherwise wipe in-progress edits). Adjusting state during render, per React docs.
  const profileFormKey = user?.id ? `${user.id}:${profileLoaded ? 'loaded' : 'pending'}` : null;
  const [profileFormFor, setProfileFormFor] = useState<string | null>(null);
  if (user && profileFormKey && profileFormKey !== profileFormFor) {
    setProfileFormFor(profileFormKey);
    setProfileDisplayName(user.displayName ?? '');
    setProfileTimezone(user.timezone ?? browserTimeZone());
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    // Until the profile loads the form holds defaults (the browser's zone); saving
    // them would overwrite the stored timezone and display name.
    if (!profileLoaded || !user) return;
    setProfileError('');
    setProfileSaving(true);
    try {
      const { error: err } = await supabase
        .from('users')
        .update({
          display_name: profileDisplayName.trim() || null,
          timezone: profileTimezone.trim() || browserTimeZone(),
        })
        .eq('id', user.id);
      if (err) throw err;
      await refreshUser();
      addToast('success', 'Profile updated');
    } catch (err) {
      setProfileError(getErrorMessage(err, 'Failed to update profile'));
    } finally {
      setProfileSaving(false);
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setPasswordError('');
    setPasswordSuccess(false);
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters');
      return;
    }
    const email = user?.email;
    if (!email) {
      setPasswordError('Email not found. Sign out and sign in again.');
      return;
    }
    setPasswordSaving(true);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password: currentPassword,
        options: { captchaToken: captchaToken || undefined },
      });
      if (signInErr) {
        const msg = signInErr.message ?? 'Verification failed';
        if (msg.toLowerCase().includes('captcha')) {
          setPasswordError('Please complete the security check and try again.');
        } else if (msg.toLowerCase().includes('invalid')) {
          setPasswordError('Current password is incorrect');
        } else {
          setPasswordError(msg);
        }
        setCaptchaToken('');
        setCaptchaKey((k) => k + 1);
        return;
      }
      const { error: updateErr } = await supabase.auth.updateUser({ password: newPassword });
      if (updateErr) throw updateErr;
      setPasswordSuccess(true);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      addToast('success', 'Password updated');
    } catch (err) {
      setPasswordError(getErrorMessage(err, 'Failed to update password'));
      setCaptchaToken('');
      setCaptchaKey((k) => k + 1);
    } finally {
      setPasswordSaving(false);
    }
  }

  return (
    <div className="settings-section">
      <h2 className="settings-section-title">{SETTINGS_SECTIONS.profile}</h2>

      <Card as="section" title="Account" className="settings-card">
        <p className="settings-desc">Your display name and timezone. Used across the app for dates and identification.</p>
        {profileError && <div className="ui-page-error" role="alert">{profileError}</div>}
        <form onSubmit={saveProfile} className="settings-form">
          <label className="ui-field">
            Email
            <input type="text" value={user?.email ?? ''} readOnly disabled className="ui-input settings-input-readonly" aria-describedby="account-email-hint" />
            <span id="account-email-hint" className="settings-desc">Email cannot be changed here. Use your auth provider or contact support.</span>
          </label>
          <label className="ui-field">
            Display name
            <input className="ui-input"
              type="text"
              value={profileDisplayName}
              onChange={(e) => setProfileDisplayName(e.target.value)}
              placeholder="Your name"
              disabled={profileSaving}
              aria-label="Display name"
            />
          </label>
          <label className="ui-field">
            Timezone
            <input className="ui-input"
              type="text"
              value={profileTimezone}
              onChange={(e) => setProfileTimezone(e.target.value)}
              placeholder="e.g. Africa/Accra, America/New_York"
              disabled={profileSaving}
              aria-label="Timezone"
              list="timezone-suggestions"
            />
            <datalist id="timezone-suggestions">
              <option value="Africa/Accra" />
              <option value="America/New_York" />
              <option value="America/Los_Angeles" />
              <option value="Europe/London" />
              <option value="Europe/Paris" />
              <option value="Asia/Tokyo" />
              <option value="UTC" />
            </datalist>
          </label>
          {profileLoaded && <TimezoneSuggestion stored={user?.storedTimezone} value={profileTimezone.trim()} onUse={setProfileTimezone} />}
          {!profileLoaded && (
            <p id="profile-loading-hint" className="settings-desc" role="status">
              Loading your saved profile… You can save once it has loaded.
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            disabled={profileSaving || !profileLoaded}
            aria-describedby={profileLoaded ? undefined : 'profile-loading-hint'}
          >
            {profileSaving ? 'Saving…' : 'Save profile'}
          </Button>
        </form>
      </Card>

      <Card as="section" title="Change password" className="settings-card">
        <p className="settings-desc">Enter your current password, then choose a new one (min 8 characters).</p>
        {passwordError && <div className="ui-page-error" role="alert">{passwordError}</div>}
        {passwordSuccess && <p className="settings-muted" role="status">Password updated. You can sign in with the new password next time.</p>}
        <form onSubmit={changePassword} className="settings-form">
          <label className="ui-field">
            Current password
            <input className="ui-input"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="••••••••"
              disabled={passwordSaving}
              autoComplete="current-password"
              aria-label="Current password"
            />
          </label>
          <label className="ui-field">
            New password
            <input className="ui-input"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min 8 characters"
              disabled={passwordSaving}
              minLength={8}
              autoComplete="new-password"
              aria-label="New password"
            />
          </label>
          <label className="ui-field">
            Confirm new password
            <input className="ui-input"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              disabled={passwordSaving}
              minLength={8}
              autoComplete="new-password"
              aria-label="Confirm new password"
            />
          </label>
          <Turnstile key={captchaKey} siteKey={captchaSiteKey} onToken={setCaptchaToken} />
          <Button type="submit" variant="primary" disabled={passwordSaving || !currentPassword || !newPassword || !confirmPassword || (!!captchaSiteKey && !captchaToken)}>
            {passwordSaving ? 'Updating…' : 'Update password'}
          </Button>
        </form>
      </Card>
    </div>
  );
}
