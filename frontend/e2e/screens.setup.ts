import fs from 'node:fs';
import path from 'node:path';
import { test as setup, expect } from '@playwright/test';
import {
  TEST_CAPTCHA_TOKEN, adminClient, anonClient, createObject, createUser, supabaseUrl,
} from './support';

const AUTH_DIR = path.join(import.meta.dirname, '.auth');
const SEEDED_STATE = path.join(AUTH_DIR, 'screens-seeded.json');
const FRESH_STATE = path.join(AUTH_DIR, 'screens-fresh.json');
/** The seeded user's first object id, for the screens that open an object. */
const SEEDED_OBJECT_FILE = path.join(AUTH_DIR, 'screens-seeded-object.json');

const SEEDED_EMAIL = 'screens-seeded@test.local';
const FRESH_EMAIL = 'screens-fresh@test.local';
const PASSWORD = 'screens-Password-1234!';

/** Signs the user in and writes the session as a browser storage state, like auth.setup.ts. */
async function writeStorageState(file: string, email: string, origin: string) {
  const written = new Map<string, string>();
  const client = anonClient({
    getItem: (k) => written.get(k) ?? null,
    setItem: (k, v) => { written.set(k, v); },
    removeItem: (k) => { written.delete(k); },
  });
  const { error } = await client.auth.signInWithPassword({
    email, password: PASSWORD, options: { captchaToken: TEST_CAPTCHA_TOKEN },
  });
  expect(error).toBeNull();

  const storageKey = `sb-${new URL(supabaseUrl()).hostname.split('.')[0]}-auth-token`;
  const session = written.get(storageKey);
  expect(session, `supabase-js should have stored the session under ${storageKey}`).toBeTruthy();
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(file, JSON.stringify({
    cookies: [],
    origins: [{ origin, localStorage: [{ name: storageKey, value: session! }] }],
  }, null, 2));
}

const DAY_MS = 24 * 60 * 60 * 1000;
const TYPES = ['note', 'document', 'sop', 'report', 'proposal', 'guideline', 'insight', 'template'];

/**
 * Two dedicated users keep other tests' objects out of the screenshots: one with a mixed set of
 * objects (pinned, due today, overdue, a very long title), one with nothing at all.
 */
setup('seed the screenshot users', async ({ baseURL }) => {
  const origin = new URL(baseURL!).origin;
  const seededId = await createUser(SEEDED_EMAIL, PASSWORD);
  await createUser(FRESH_EMAIL, PASSWORD);

  // Start clean so a re-run does not pile up duplicates.
  const { error: wipeError } = await adminClient().from('knowledge_objects').delete().eq('user_id', seededId);
  if (wipeError) throw wipeError;

  const now = Date.now();
  const ids: string[] = [];
  for (let i = 0; i < 12; i += 1) {
    let title = `Ranking notes ${i + 1}`;
    const opts: Parameters<typeof createObject>[2] = { userId: seededId, type: TYPES[i % TYPES.length] };
    if (i < 2) opts.is_pinned = true;
    else if (i < 4) opts.due_at = new Date(now).toISOString();
    else if (i === 4) opts.due_at = new Date(now - 2 * DAY_MS).toISOString();
    else if (i === 5) title = `A very long title ${'x'.repeat(200)}`.slice(0, 200);
    const { id } = await createObject(title, `Body of ${title.slice(0, 40)}.`, opts);
    ids.push(id);
  }

  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(SEEDED_OBJECT_FILE, JSON.stringify({ id: ids[0] }));
  await writeStorageState(SEEDED_STATE, SEEDED_EMAIL, origin);
  await writeStorageState(FRESH_STATE, FRESH_EMAIL, origin);
});
