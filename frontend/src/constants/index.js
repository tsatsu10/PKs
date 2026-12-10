/**
 * Shared constants for PKS frontend.
 * Keeps types and event names in sync with backend (Supabase enums / webhook-deliver).
 */

/** Knowledge object types (must match DB enum knowledge_object_type) */
export const OBJECT_TYPES = [
  'note',
  'document',
  'sop',
  'report',
  'proposal',
  'guideline',
  'insight',
  'template',
  'concept',
  'tool',
  'incident',
  'case',
  'research_paper',
  'decision',
  'prompt',
  'bookmark',
  'meeting_notes',
  'quote',
  'recipe',
  'person',
  'howto',
];

/** Object status (must match DB CHECK: draft, active, archived) */
export const OBJECT_STATUSES = ['draft', 'active', 'archived'];

/** Format object type for display: underscores → spaces (e.g. research_paper → "research paper"). */
export function formatObjectTypeLabel(type) {
  if (!type || typeof type !== 'string') return '';
  return type.replace(/_/g, ' ');
}

/** Integration types (stored in integrations.type) */
export const INTEGRATION_TYPES = ['webhook'];

/** Webhook event ids and labels (used by webhook-deliver Edge Function) */
export const WEBHOOK_EVENTS = [
  { id: 'object.created', label: 'Object created' },
  { id: 'prompt_run.completed', label: 'Prompt run completed' },
  { id: 'export.completed', label: 'Export completed' },
];

/** Audit log action values (stored in audit_logs.action) */
export const AUDIT_ACTIONS = {
  OBJECT_CREATE: 'object_create',
  OBJECT_UPDATE: 'object_update',
  OBJECT_DELETE: 'object_delete',
  PROMPT_RUN: 'prompt_run',
  EXPORT_RUN: 'export_run',
  OBJECT_DELETE_PERMANENT: 'object_delete_permanent',
  OBJECT_PURGED: 'object_purged',
};

/** Days an object stays in Trash before the daily purge (matches the SQL interval '30 days'). */
export const TRASH_RETENTION_DAYS = 30;

/** Entity types for audit logs (audit_logs.entity_type) */
export const AUDIT_ENTITY_TYPES = {
  KNOWLEDGE_OBJECT: 'knowledge_object',
  PROMPT_RUN: 'prompt_run',
  EXPORT_JOB: 'export_job',
};

/** Ordered list of audit action values for filter dropdowns (matches audit_logs.action) */
export const AUDIT_ACTION_LIST = [
  'object_create',
  'object_update',
  'object_delete',
  'prompt_run',
  'export_run',
  'object_delete_permanent',
  'object_purged',
];

/** localStorage: set once the user has run a prompt (Home's Getting started; per user). */
export const ONBOARDING_PROMPT_KEY = 'pks-onboarding-prompt';

/** localStorage: the user's saved views on All objects (per user; cleared on logout). */
export const SAVED_FILTERS_KEY = 'pks-saved-filters';

/** Run prompt providers (must match PROVIDERS in supabase/functions/run-prompt). */
// The first entry is the server default (empty selection in Run prompt).
export const AI_PROVIDERS = [
  { id: 'anthropic', label: 'Claude', keyPlaceholder: 'sk-ant-… (from console.anthropic.com)' },
  { id: 'deepseek', label: 'DeepSeek', keyPlaceholder: 'sk-… (from platform.deepseek.com/api_keys)' },
];

export const AI_PROVIDER_IDS = AI_PROVIDERS.map((p) => p.id);

export const DEFAULT_AI_PROVIDER = 'anthropic';

/**
 * AI/LLM models for "Run prompt" (must match PROVIDERS in supabase/functions/run-prompt/lib.ts).
 * `server: true` marks the models the shared server key may run.
 */
export const AI_MODELS = [
  { id: 'deepseek-chat', label: 'DeepSeek Chat', provider: 'deepseek', server: true },
  { id: 'deepseek-reasoner', label: 'DeepSeek Reasoner', provider: 'deepseek', server: true },
  { id: 'claude-opus-5', label: 'Claude Opus 5', provider: 'anthropic', server: false },
  { id: 'claude-sonnet-5', label: 'Claude Sonnet 5', provider: 'anthropic', server: true },
];

export const DEFAULT_AI_MODEL_BY_PROVIDER = {
  deepseek: 'deepseek-chat',
  anthropic: 'claude-opus-5',
};

export const DEFAULT_SERVER_AI_MODEL_BY_PROVIDER = {
  deepseek: 'deepseek-chat',
  anthropic: 'claude-sonnet-5',
};

export const DEFAULT_AI_MODEL = DEFAULT_SERVER_AI_MODEL_BY_PROVIDER[DEFAULT_AI_PROVIDER];

export function aiProviderLabel(providerId) {
  return AI_PROVIDERS.find((p) => p.id === providerId)?.label ?? providerId;
}
