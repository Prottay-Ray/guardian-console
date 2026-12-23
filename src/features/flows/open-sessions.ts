import { useMemo, useSyncExternalStore } from 'react';
import type { EditorSession } from '@/api/types';
import { useMe } from '@/features/auth';
import { safeStorage } from '@/lib/storage';
import { useNow } from '@/lib/use-now';

/*
 * The server cannot list a user's editing sessions, so this browser remembers the ones that hold
 * changes which are not in a draft yet. Only the ID and the name are kept, never the flow itself.
 */

export interface OpenSession {
  id: string;
  flowId: number | null;
  flowName: string;
  expiresAt: string;
}

const listeners = new Set<() => void>();

const keyOf = (userId: number) => `guardian.open-sessions.${userId}`;

function read(raw: string | null): OpenSession[] {
  if (raw === null) {
    return [];
  }
  try {
    return JSON.parse(raw) as OpenSession[];
  } catch {
    return [];
  }
}

function write(userId: number, sessions: OpenSession[]): void {
  if (sessions.length === 0) {
    safeStorage.remove(keyOf(userId));
  } else {
    safeStorage.set(keyOf(userId), JSON.stringify(sessions));
  }
  listeners.forEach((notify) => notify());
}

export function rememberSession(
  userId: number,
  { id, flowId, flowName, expiresAt }: Pick<EditorSession, keyof OpenSession>,
): void {
  const now = Date.now();
  const others = read(safeStorage.get(keyOf(userId))).filter(
    (it) => it.id !== id && Date.parse(it.expiresAt) > now,
  );
  write(userId, [{ id, flowId, flowName, expiresAt }, ...others]);
}

export function forgetSession(userId: number, sessionId: string): void {
  const sessions = read(safeStorage.get(keyOf(userId)));
  if (sessions.some((it) => it.id === sessionId)) {
    write(
      userId,
      sessions.filter((it) => it.id !== sessionId),
    );
  }
}

export function useOpenSessions(): OpenSession[] {
  const userId = useMe().id;
  const now = useNow();
  const raw = useSyncExternalStore(subscribe, () => safeStorage.get(keyOf(userId)));
  return useMemo(() => read(raw).filter((it) => Date.parse(it.expiresAt) > now), [raw, now]);
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  window.addEventListener('storage', notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener('storage', notify);
  };
}
