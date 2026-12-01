import { useSyncExternalStore } from 'react';
import { useAuth } from '../context/AuthContext';
import { useDashboardStats } from '../data/dashboard';
import { useDomains } from '../data/taxonomy';
import { ONBOARDING_PROMPT_KEY } from '../constants';

/**
 * Home's Getting started steps. The backend records no "has captured / organised / run a prompt"
 * flags, so capture and organise come from existing data and the prompt step from this device.
 */
export type OnboardingStep = 'prompt';
export type OnboardingProgress = { capture: boolean; organise: boolean; prompt: boolean };
/** `ready` is false until the object count and the domains have loaded (the steps aren't known yet). */
export type OnboardingState = OnboardingProgress & { ready: boolean };

const CHANGE_EVENT = 'pks-onboarding-change';

function readPromptFlag(): boolean {
  try { return localStorage.getItem(ONBOARDING_PROMPT_KEY) === 'true'; } catch { return false; }
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Record a step done on this device (a successful prompt run). */
export function markOnboarding(step: OnboardingStep): void {
  if (step !== 'prompt' || readPromptFlag()) return;
  try { localStorage.setItem(ONBOARDING_PROMPT_KEY, 'true'); } catch { return; }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** capture: any object exists; organise: any domain exists; prompt: a prompt has been run. */
export function useOnboardingProgress(): OnboardingState {
  const { user } = useAuth() as { user: { id: string } | null };
  const stats = useDashboardStats(!!user);
  const domains = useDomains(user?.id ?? null);
  const prompt = useSyncExternalStore(subscribe, readPromptFlag, () => false);
  const total = Number((stats.data as { total?: unknown } | undefined)?.total ?? 0);
  const ready = stats.data !== undefined && domains.data !== undefined;
  return { capture: total > 0, organise: (domains.data?.length ?? 0) > 0, prompt, ready };
}
