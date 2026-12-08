import { useId, useMemo, useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import Turnstile from '../../../components/Turnstile';
import TimezoneSuggestion from '../../../components/TimezoneSuggestion';
import Avatar from '../../../components/ui/Avatar';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Field from '../../../components/ui/Field';
import Input from '../../../components/ui/Input';
import Select from '../../../components/ui/Select';
import { useToast } from '../../../components/ui/Toaster';
import { useAuth } from '../../../context/AuthContext';
import { useEmailConfirmed } from '../../../data/authUser';
import { supabase } from '../../../lib/supabase';
import { getErrorMessage } from '../../../lib/errors';
import { accountName } from '../../../lib/accountName';
import { browserTimeZone, timeZoneOptions } from '../../../lib/timezone';
import { SETTINGS_SECTIONS } from '../../shell/routeMeta';

type ProfileUser = { id: string; email?: string; displayName?: string | null; timezone?: string | null; storedTimezone?: string | null };
type ProfileAuth = { user: ProfileUser | null; refreshUser: () => Promise<unknown>; profileLoaded: boolean };

/** Board 30: the profile card (avatar, name, email, timezone) and the Password card. */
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
  const [passwordOpen, setPasswordOpen] = useState(false);
  const emailConfirmed = useEmailConfirmed(user?.id ?? null);
  const confirmedId = useId();
  const tzHintId = useId();
  const passwordFormId = useId();
  const detectedZone = browserTimeZone();
  const zones = useMemo(() => timeZoneOptions(profileTimezone, detectedZone), [profileTimezone, detectedZone]);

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

      <Card className="settings-card">
        <div className="settings-profile-head">
          <Avatar name={accountName(user)} email={user?.email} size={64} />
          <p className="settings-profile-name">{user?.displayName || user?.email}</p>
        </div>
        {profileError && <div className="ui-page-error" role="alert">{profileError}</div>}
        <form onSubmit={saveProfile}>
          <div className="settings-grid">
            <Field label="Name">
              {({ id }) => (
                <Input id={id} value={profileDisplayName} onChange={(e) => setProfileDisplayName(e.target.value)}
                  placeholder="Your name" disabled={profileSaving} autoComplete="name" />
              )}
            </Field>
            <Field label="Email">
              {({ id }) => (
                <>
                  <Input id={id} type="email" value={user?.email ?? ''} readOnly className="settings-input-readonly"
                    aria-describedby={emailConfirmed ? confirmedId : undefined} />
                  {emailConfirmed && (
                    <p id={confirmedId} className="settings-confirmed"><Check size={14} aria-hidden="true" /> Confirmed</p>
                  )}
                </>
              )}
            </Field>
            <Field label="Timezone">
              {({ id }) => (
                <Select id={id} value={profileTimezone} onChange={(e) => setProfileTimezone(e.target.value)}
                  disabled={profileSaving} aria-describedby={tzHintId}>
                  {zones.map((z) => <option key={z} value={z}>{z === detectedZone ? `${z} · detected` : z}</option>)}
                </Select>
              )}
            </Field>
            <p id={tzHintId} className="settings-desc settings-tz-hint">Used for “today”, due dates and reminders.</p>
          </div>
          {profileLoaded && <TimezoneSuggestion stored={user?.storedTimezone} value={profileTimezone.trim()} onUse={setProfileTimezone} />}
          {!profileLoaded && (
            <p id="profile-loading-hint" className="settings-desc" role="status">
              Loading your saved profile… You can save once it has loaded.
            </p>
          )}
          <Button
            type="submit"
            variant="primary"
            className="settings-submit"
            disabled={profileSaving || !profileLoaded}
            aria-describedby={profileLoaded ? undefined : 'profile-loading-hint'}
          >
            {profileSaving ? 'Saving…' : 'Save profile'}
          </Button>
        </form>
      </Card>

      <Card as="section" title="Password" className="settings-card">
        <p className="settings-desc">You’ll be asked for your current password and a quick check.</p>
        <Button aria-expanded={passwordOpen} aria-controls={passwordFormId} onClick={() => setPasswordOpen((o) => !o)}>
          Change password
        </Button>
        {passwordOpen && (
          <form id={passwordFormId} onSubmit={changePassword} className="settings-stack">
            {passwordError && <div className="ui-page-error" role="alert">{passwordError}</div>}
            {passwordSuccess && <p className="settings-muted" role="status">Password updated. You can sign in with the new password next time.</p>}
            <div className="settings-grid">
              <Field label="Current password">
                {({ id }) => (
                  <Input id={id} type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="••••••••" disabled={passwordSaving} autoComplete="current-password" />
                )}
              </Field>
              <Field label="New password" hint="At least 8 characters.">
                {({ id, describedBy }) => (
                  <Input id={id} type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)}
                    disabled={passwordSaving} minLength={8} autoComplete="new-password" aria-describedby={describedBy} />
                )}
              </Field>
              <Field label="Confirm new password">
                {({ id }) => (
                  <Input id={id} type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••" disabled={passwordSaving} minLength={8} autoComplete="new-password" />
                )}
              </Field>
            </div>
            <Turnstile key={captchaKey} siteKey={captchaSiteKey} onToken={setCaptchaToken} />
            <Button type="submit" variant="primary" className="settings-submit" disabled={passwordSaving || !currentPassword || !newPassword || !confirmPassword || (!!captchaSiteKey && !captchaToken)}>
              {passwordSaving ? 'Updating…' : 'Update password'}
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}
