/* global process */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { expect, type Locator, type Page } from '@playwright/test';

/** The e2e user (created by auth.setup.ts on the local stack). */
export const E2E_EMAIL = 'e2e-user@test.local';
export const E2E_PASSWORD = 'e2e-Password-1234!';

/**
 * Cloudflare's always-pass Turnstile token. The local stack's captcha secret
 * (supabase/config.toml, 1x000…AA) is the matching always-pass test secret.
 */
export const TEST_CAPTCHA_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX';

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing ${name}. Run the e2e tests against a local stack; see e2e/README.md.`);
  return value;
}

/** The local stack's URL. Refuses anything else: setup creates a user and tests write objects. */
export function supabaseUrl(): string {
  const url = required('VITE_SUPABASE_URL');
  if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
    throw new Error(`e2e tests only run against a local Supabase stack, not ${url}`);
  }
  return url;
}
const anonKey = () => required('VITE_SUPABASE_ANON_KEY');
const serviceRoleKey = () => required('SUPABASE_SERVICE_ROLE_KEY');

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

/** Service-role client: seeds rows and reads what really reached the database. Never ships. */
export function adminClient(): SupabaseClient {
  return createClient(supabaseUrl(), serviceRoleKey(), noSession);
}

export function anonClient(storage?: { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }): SupabaseClient {
  return createClient(supabaseUrl(), anonKey(), {
    auth: { persistSession: !!storage, autoRefreshToken: false, storage },
  });
}

let cachedUserId: string | null = null;

export async function e2eUserId(): Promise<string> {
  if (cachedUserId) return cachedUserId;
  const { data, error } = await adminClient().from('users').select('id').eq('email', E2E_EMAIL).single();
  if (error) throw error;
  cachedUserId = data.id as string;
  return cachedUserId;
}

export type ObjectOptions = { type?: string; is_pinned?: boolean; due_at?: string; userId?: string };

/** A fresh object (the e2e user's unless `opts.userId` says otherwise), with Markdown content (the editor parses it). */
export async function createObject(title: string, content = 'First line.', opts: ObjectOptions = {}): Promise<{ id: string }> {
  const userId = opts.userId ?? await e2eUserId();
  const slug = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
  const { data, error } = await adminClient()
    .from('knowledge_objects')
    .insert({
      user_id: userId,
      type: opts.type ?? 'note',
      title,
      content,
      slug,
      ...(opts.is_pinned !== undefined && { is_pinned: opts.is_pinned }),
      ...(opts.due_at !== undefined && { due_at: opts.due_at }),
    })
    .select('id')
    .single();
  if (error) throw error;
  return { id: data.id as string };
}

/** A confirmed user (idempotent: an existing one is looked up); returns the user id. */
export async function createUser(email: string, password: string): Promise<string> {
  const admin = adminClient();
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error && !/already|registered|exists/i.test(error.message)) throw error;
  if (data?.user) return data.user.id;
  const { data: row, error: lookupError } = await admin.from('users').select('id').eq('email', email).single();
  if (lookupError) throw lookupError;
  return row.id as string;
}

/** What the database holds now: the trigger-derived plain text of the object's content. */
export async function serverContentText(objectId: string): Promise<string> {
  const { data, error } = await adminClient()
    .from('knowledge_objects')
    .select('content_text')
    .eq('id', objectId)
    .single();
  if (error) throw error;
  return (data.content_text as string | null) ?? '';
}

export type VersionSnapshot = { version: number; change_reason: string | null; text: string };

/** The object's version history, newest first; `text` is the snapshot's content (JSON and Markdown). */
export async function serverVersions(objectId: string): Promise<VersionSnapshot[]> {
  const { data, error } = await adminClient()
    .from('knowledge_object_versions')
    .select('version, change_reason, content, content_json')
    .eq('knowledge_object_id', objectId)
    .order('version', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((v) => ({
    version: v.version as number,
    change_reason: v.change_reason as string | null,
    text: `${v.content ?? ''}\n${JSON.stringify(v.content_json ?? null)}`,
  }));
}

/** The BlockNote editing surface on the object page. */
export const editorSurface = (page: Page) => page.locator('.blocknote-editor-wrapper [contenteditable="true"]').first();

export const saveIndicator = (page: Page) => page.locator('.save-indicator');

/** Open an object and wait until its editor accepts input. */
export async function openObject(page: Page, objectId: string) {
  await page.goto(`/objects/${objectId}`);
  await expect(editorSurface(page)).toBeVisible();
}

/** Put the cursor at the end of the document and type `text` (no per-key delay). */
export async function typeAtEnd(page: Page, text: string) {
  const surface = editorSurface(page);
  await surface.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type(text);
}

/**
 * Wait for finite CSS animations and transitions (entry fades) to finish, so axe and
 * screenshots see final colours, not a half-faded element. Endless ones (spinners) are skipped.
 */
export async function settleAnimations(page: Page) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

/*
 * Phone states a route alone doesn't show (≤ 768 px only): the object page's sheets and All
 * objects' selection mode. Each opens its state on a loaded page and resolves once the state's
 * content is shown. Shared by the a11y-mobile axe passes and the screens harness.
 */

const SHOWN = { state: 'visible', timeout: 15_000 } as const;

async function shownSheet(page: Page, name: string): Promise<Locator> {
  const sheet = page.getByRole('dialog', { name, exact: true });
  await sheet.waitFor(SHOWN);
  return sheet;
}

/** The object page's floating toolbar (Links, AI, Share, Details). */
const objectToolbar = (page: Page) => page.getByRole('toolbar', { name: 'Object', exact: true });

/** /objects/:id: "Details" in the toolbar opens the Details sheet (M19), shown once Status is. */
export async function openDetailsSheet(page: Page) {
  await objectToolbar(page).getByRole('button', { name: 'Details', exact: true }).click();
  const sheet = await shownSheet(page, 'Details');
  await sheet.getByRole('combobox', { name: 'Status', exact: true }).waitFor(SHOWN);
}

/**
 * /objects/:id: "Links <n>" in the toolbar opens the Connections sheet (M05) on "Links out";
 * `side: 'Backlinks'` then picks the other segment.
 */
export async function openConnectionsSheet(page: Page, side: 'Links out' | 'Backlinks' = 'Links out') {
  await objectToolbar(page).getByRole('button', { name: /^Links \d+$/ }).click();
  const sheet = await shownSheet(page, 'Connections');
  const segment = sheet.getByRole('radio', { name: side, exact: true });
  if (side !== 'Links out') await segment.click();
  await expect(segment).toHaveAttribute('aria-checked', 'true');
}

/** /objects/:id: More → "Version history" (M20), shown once its Save version is. */
export async function openVersionHistorySheet(page: Page) {
  await page.getByRole('button', { name: 'More actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Version history', exact: true }).click();
  const sheet = await shownSheet(page, 'Version history');
  await sheet.getByRole('button', { name: 'Save version', exact: true }).waitFor(SHOWN);
}

/** /objects/:id: More → "Files & export" (M24), shown once its export Format is. */
export async function openFilesSheet(page: Page) {
  await page.getByRole('button', { name: 'More actions', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Files & export', exact: true }).click();
  const sheet = await shownSheet(page, 'Files & export');
  await sheet.getByRole('combobox', { name: 'Format', exact: true }).waitFor(SHOWN);
}

/**
 * /objects: ticking the first row's checkbox starts selection mode (M48), the state a 500 ms
 * press starts: "1 selected · Cancel" in the header and the bulk bar above the tab bar.
 */
export async function startSelection(page: Page) {
  await page.locator('[data-object-index]').first().getByRole('checkbox').check();
  await page.getByRole('toolbar', { name: 'Bulk actions for 1 selected', exact: true }).waitFor(SHOWN);
  await page.getByRole('button', { name: 'Cancel', exact: true }).waitFor(SHOWN);
}

/** A string that can only have come from this test run. */
export const marker = (label: string) => `${label}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
