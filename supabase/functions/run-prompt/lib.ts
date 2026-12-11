/** Pure run-prompt logic: provider config, request validation, model choice, message building. */

export type Provider = "deepseek" | "anthropic";

export const LIMITS = { MAX_PROMPT_TEXT: 16_384, MAX_OBJECT_TITLE: 200, MAX_OBJECT_CONTENT: 50_000 } as const;

export const PROVIDERS: Record<Provider, {
  label: string;
  serverKeyEnv: string;
  userModels: string[];
  userDefault: string;
  serverModels: string[];
  serverDefault: string;
}> = {
  deepseek: {
    label: "DeepSeek",
    serverKeyEnv: "DEEPSEEK_API_KEY",
    userModels: ["deepseek-chat", "deepseek-reasoner"],
    userDefault: "deepseek-chat",
    serverModels: ["deepseek-chat", "deepseek-reasoner"],
    serverDefault: "deepseek-chat",
  },
  anthropic: {
    label: "Claude",
    serverKeyEnv: "ANTHROPIC_API_KEY",
    userModels: ["claude-opus-5", "claude-sonnet-5"],
    userDefault: "claude-opus-5",
    // Shared server key: the cheaper model only (owner decision 2026-09-27).
    serverModels: ["claude-sonnet-5"],
    serverDefault: "claude-sonnet-5",
  },
};

/** Provider for server-key runs when the request names none (owner decision 2026-10-13: Claude). */
export const DEFAULT_SERVER_PROVIDER: Provider = "anthropic";

export function isProvider(v: unknown): v is Provider {
  return v === "deepseek" || v === "anthropic";
}

/** The model actually used: requested if allowed for this key type, else the default. */
export function pickModel(provider: Provider, requested: string, usingServerKey: boolean): string {
  const cfg = PROVIDERS[provider];
  const allowed = usingServerKey ? cfg.serverModels : cfg.userModels;
  return allowed.includes(requested) ? requested : (usingServerKey ? cfg.serverDefault : cfg.userDefault);
}

/**
 * Per-user daily counters a server-key run consumes, narrowest first, so hitting the per-provider
 * cap does not also burn a unit of the per-user total (the global cap is separate, and checked last).
 */
export function serverKeyCaps(provider: Provider, limits: { total: number; anthropic: number }): Array<{ scope: string; limit: number }> {
  const caps: Array<{ scope: string; limit: number }> = [];
  if (provider === "anthropic") caps.push({ scope: "server_key:anthropic", limit: limits.anthropic });
  caps.push({ scope: "server_key", limit: limits.total });
  return caps;
}

export type FailureBody = { error: string; code: string; hint: string };

export const EMPTY_OUTPUT_BODY: FailureBody = {
  error: "The AI returned no answer",
  code: "EMPTY_OUTPUT",
  hint: "Try again, or shorten the prompt.",
};

/** R14: an empty answer is a failure; a max-length stop is reported, never silent. */
export function completionOutcome(
  provider: Provider,
  stopReason: string | null | undefined,
  text: string,
): { empty: boolean; outputTruncated: boolean } {
  const outputTruncated = provider === "anthropic" ? stopReason === "max_tokens" : stopReason === "length";
  return { empty: !text.trim(), outputTruncated };
}

/**
 * Maps a non-HTTP upstream failure (network/DNS/TLS error, timeout while connecting or reading the
 * body, unparseable body) to a response. Timeouts are 504; the rest 502, generic on the server key.
 */
export function upstreamFailure(e: unknown, usingServerKey: boolean, label: string): { status: number; body: FailureBody } {
  const name = e instanceof Error || e instanceof DOMException ? e.name : "";
  if (name === "TimeoutError" || name === "AbortError") {
    return { status: 504, body: { error: "AI request timed out", code: "UPSTREAM_TIMEOUT", hint: "Try again, or shorten the prompt." } };
  }
  if (usingServerKey) {
    return { status: 502, body: { error: "AI request failed", code: "UPSTREAM_ERROR", hint: "Try again in a moment." } };
  }
  const detail = redactSecrets(e instanceof Error ? e.message : String(e));
  return { status: 502, body: { error: `${label} request failed: ${detail}`, code: "UPSTREAM_ERROR", hint: "Try again in a moment." } };
}

/** Masks API-key-shaped tokens (sk-…, including sk-ant-…) before text is logged or stored. */
export function redactSecrets(text: string): string {
  return text.replace(/\bsk-[A-Za-z0-9_-]{8,}/g, "sk-***");
}

/** The prompt_runs.output recorded for a failed or refused run: the user-facing error. */
export function failedRunOutput(body: Record<string, unknown>): string {
  const error = typeof body.error === "string" && body.error ? body.error : "AI request failed";
  return redactSecrets(error);
}

export function buildUserMessage(title: string, content: string, prompt: string): { message: string; truncated: boolean } {
  const t = title.slice(0, LIMITS.MAX_OBJECT_TITLE);
  const truncated = content.length > LIMITS.MAX_OBJECT_CONTENT;
  const c = content.slice(0, LIMITS.MAX_OBJECT_CONTENT);
  if (!t && !c) return { message: prompt, truncated: false };
  return { message: `Document title: ${t}\n\nContent:\n${c || "(none)"}\n\nTask:\n${prompt}`, truncated };
}

export type RunRequest = {
  promptText: string;
  objectId: string | null;
  promptTemplateId: string | null;
  legacyTitle: string;
  legacyContent: string;
  provider: Provider | null;
  model: string;
  userProviderId: string | null;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const optionalUuid = (v: unknown): string | null | undefined =>
  v == null || v === "" ? null : (typeof v === "string" && UUID.test(v) ? v : undefined);

export function parseRunRequest(body: unknown): { ok: true; value: RunRequest } | { ok: false; error: string } {
  if (!body || typeof body !== "object") return { ok: false, error: "Invalid JSON body" };
  const b = body as Record<string, unknown>;
  if (typeof b.promptText !== "string" || !b.promptText.trim()) return { ok: false, error: "promptText (string) is required" };
  if (b.promptText.length > LIMITS.MAX_PROMPT_TEXT) {
    return { ok: false, error: `promptText must be at most ${LIMITS.MAX_PROMPT_TEXT} characters` };
  }
  const objectId = optionalUuid(b.object_id);
  const promptTemplateId = optionalUuid(b.prompt_template_id);
  const userProviderId = optionalUuid(b.user_provider_id);
  if (objectId === undefined || promptTemplateId === undefined || userProviderId === undefined) {
    return { ok: false, error: "object_id, prompt_template_id and user_provider_id must be UUIDs" };
  }
  return {
    ok: true,
    value: {
      promptText: b.promptText,
      objectId,
      promptTemplateId,
      legacyTitle: typeof b.objectTitle === "string" ? b.objectTitle : "",
      legacyContent: typeof b.objectContent === "string" ? b.objectContent : "",
      provider: isProvider(b.provider) ? b.provider : null,
      model: typeof b.model === "string" ? b.model.trim() : "",
      userProviderId,
    },
  };
}

/** The template id to record on a run: only when the caller owns it; otherwise null (never throws). */
export async function ownedTemplateId(
  templateId: string | null | undefined,
  isOwned: (id: string) => Promise<boolean>,
): Promise<string | null> {
  if (!templateId) return null;
  try {
    return (await isOwned(templateId)) ? templateId : null;
  } catch {
    return null;
  }
}
