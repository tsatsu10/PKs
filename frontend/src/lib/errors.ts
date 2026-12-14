import { onlineManager } from '@tanstack/react-query';

export type ErrorKind =
  | 'offline' | 'network' | 'auth' | 'permission' | 'not_found'
  | 'conflict' | 'validation' | 'rate_limited' | 'server' | 'unknown';

export type MessageOverrides = Partial<Record<ErrorKind, string>> & { fallback?: string; message?: string };

const RLS_HINT =
  'Permission denied. Sign out and sign in again. If you just registered, confirm your email first.';

export const ERROR_MESSAGES: Record<Exclude<ErrorKind, 'unknown'>, string> = {
  offline: "You're offline. This will work again once you're back online.",
  network: "Couldn't reach the server. Check your connection and try again.",
  auth: 'Your session expired. Sign in again.',
  permission: RLS_HINT,
  not_found: "That item doesn't exist or was deleted.",
  conflict: 'That name is already taken.',
  validation: "Some of that input isn't valid. Check it and try again.",
  rate_limited: 'Too many requests. Wait a moment and try again.',
  server: 'Something went wrong on our side. Try again in a moment.',
};

const DEFAULT_FALLBACK = 'Something went wrong';
const NETWORK_TEXT = /Failed to fetch|Load failed|NetworkError when attempting to fetch resource|Failed to send a request to the Edge Function/i;
const SERVER_CODES = /^(PGRST0\d\d|57014|53\d{3}|08\d{3}|XX\d{3})$/;

type ErrorLike = { message?: unknown; code?: unknown; status?: unknown; name?: unknown; context?: unknown };

function fields(err: unknown): { message: string; code: string; status: number | null } {
  if (typeof err === 'string') return { message: err, code: '', status: null };
  if (err == null || typeof err !== 'object') return { message: '', code: '', status: null };
  const e = err as ErrorLike;
  const ctx = e.context as { status?: unknown } | undefined;
  const status = typeof e.status === 'number' ? e.status
    : ctx && typeof ctx.status === 'number' ? ctx.status : null;
  return { message: typeof e.message === 'string' ? e.message : '', code: typeof e.code === 'string' ? e.code : '', status };
}

export function classifyError(err: unknown): ErrorKind {
  const { message, code, status } = fields(err);
  if (NETWORK_TEXT.test(message) || (err as ErrorLike | null)?.name === 'FunctionsFetchError') {
    return onlineManager.isOnline() ? 'network' : 'offline';
  }
  if (code === 'PGRST301' || code === 'PGRST302' || status === 401 || /JWT expired/i.test(message)) return 'auth';
  if (code === '42501' || status === 403 || /row-level security/i.test(message)) return 'permission';
  if (code === 'PGRST116' || status === 404) return 'not_found';
  if (code === '23505' || status === 409) return 'conflict';
  if (status === 429) return 'rate_limited';
  if (SERVER_CODES.test(code) || (status !== null && status >= 500)) return 'server';
  if (/^22/.test(code) || code === '23502' || code === '23503' || code === '23514' || code === 'P0001'
    || /^PGRST[12]\d\d$/.test(code) || status === 400 || status === 422) return 'validation';
  return 'unknown';
}

const ALREADY_REGISTERED = 'An account with this email already exists. Sign in instead.';

/** Supabase Auth error codes whose meaning the generic 400/422 "validation" line would hide. */
export const AUTH_ERROR_MESSAGES: Record<string, string> = {
  invalid_credentials: 'Invalid email or password. Please try again.',
  email_not_confirmed: 'Please check your email and click the confirmation link before signing in.',
  user_already_exists: ALREADY_REGISTERED,
  email_exists: ALREADY_REGISTERED,
  same_password: 'Your new password must be different from your current one.',
  email_address_invalid: 'Enter a valid email address.',
  signup_disabled: 'New sign-ups are turned off right now.',
};

export const CAPTCHA_RETRY = 'Please complete the security check and try again.';
export const CAPTCHA_NOT_CONFIGURED =
  'This form needs a security check, but this build has no captcha site key (VITE_TURNSTILE_SITE_KEY).';

/**
 * Message for a Supabase Auth error (sign-in, sign-up, password reset). Checks the auth error
 * code first, since getErrorMessage maps every 400/422 to the generic "input isn't valid" line.
 * `captchaSiteKey` says whether the page can show the captcha widget at all.
 */
export function getAuthErrorMessage(err: unknown, fallback: string, captchaSiteKey = ''): string {
  const { message, code } = fields(err);
  if (AUTH_ERROR_MESSAGES[code]) return AUTH_ERROR_MESSAGES[code];
  // Supabase's weak_password text lists what the password is missing.
  if (code === 'weak_password') return message || 'That password is too weak. Choose a stronger one.';
  const raw = `${code} ${message}`.toLowerCase();
  if (raw.includes('captcha')) return captchaSiteKey ? CAPTCHA_RETRY : CAPTCHA_NOT_CONFIGURED;
  // Older auth servers send no code; match their text.
  if (raw.includes('email not confirmed')) return AUTH_ERROR_MESSAGES.email_not_confirmed;
  if (raw.includes('invalid login')) return AUTH_ERROR_MESSAGES.invalid_credentials;
  return getErrorMessage(err, fallback);
}

/** Messages written for people: strings, plain `Error`s thrown by app code, and SQL `RAISE EXCEPTION` text. */
export function isAppMessage(err: unknown): boolean {
  if (typeof err === 'string') return true;
  if (err instanceof Error) return err.constructor === Error;
  return fields(err).code === 'P0001';
}

export function getErrorMessage(err: unknown, fallbackOrOverrides?: string | MessageOverrides): string {
  const o: MessageOverrides = typeof fallbackOrOverrides === 'string'
    ? { fallback: fallbackOrOverrides }
    : fallbackOrOverrides ?? {};
  const fallback = o.fallback || DEFAULT_FALLBACK;
  if (o.message) return o.message;
  if (err == null || err === '') return fallback;
  const kind = classifyError(err);
  if (o[kind]) return o[kind] as string;
  if (kind !== 'permission' && isAppMessage(err)) {
    const { message } = fields(err);
    if (message) return message;
  }
  return kind === 'unknown' ? fallback : ERROR_MESSAGES[kind];
}
