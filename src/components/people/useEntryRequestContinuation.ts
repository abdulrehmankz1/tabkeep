import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { normalizeRequestToken } from '../../lib/entryRequest';

const REQUEST_LINK = /(?:^|\/)entry-request\/?\?([^#]*)/;

export function buildEntryRequestRoute(token: string): `/entry-request?token=${string}` {
  return `/entry-request?token=${token}`;
}

export function parseEntryRequestToken(url: string): string | null {
  const query = REQUEST_LINK.exec(url)?.[1];
  return query ? normalizeRequestToken(new URLSearchParams(query).get('token')) : null;
}

export function useEntryRequestContinuation(ready: boolean, canOpen: boolean) {
  const pendingToken = useRef<string | null>(null);
  const wasBlocked = useRef(false);
  const open = useRef(false);

  useEffect(() => {
    const remember = (url: string | null) => {
      const token = url ? parseEntryRequestToken(url) : null;
      if (token && !open.current) pendingToken.current = token;
    };
    Linking.getInitialURL()
      .then(remember)
      .catch((error) => console.warn('[requests] reading initial link failed', error));
    const subscription = Linking.addEventListener('url', ({ url }) => remember(url));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    open.current = ready && canOpen;
    if (!ready) return;
    if (!canOpen) {
      wasBlocked.current = true;
      return;
    }
    const token = pendingToken.current;
    const blocked = wasBlocked.current;
    pendingToken.current = null;
    wasBlocked.current = false;
    if (token && blocked) setTimeout(() => router.push(buildEntryRequestRoute(token)), 0);
  }, [ready, canOpen]);
}
