import { router } from 'expo-router';

const LOCK_MS = 600;
const BACK_LOCK_MS = 900;
const SAME_TARGET_MS = 1500;
let locked = false;
let lastPushKey = '';
let lastPushAt = 0;

function withLock(fn: () => void, lockMs: number = LOCK_MS): boolean {
  if (locked) return false;
  locked = true;
  setTimeout(() => {
    locked = false;
  }, lockMs);
  fn();
  return true;
}

// Returns true if navigation happened (false while a recent navigation holds the lock).
export function safePush(href: Parameters<typeof router.push>[0]): boolean {
  const key = typeof href === 'string' ? href : JSON.stringify(href);
  const now = Date.now();
  if (key === lastPushKey && now - lastPushAt < SAME_TARGET_MS) return false;
  const moved = withLock(() => router.push(href));
  if (moved) {
    lastPushKey = key;
    lastPushAt = now;
  }
  return moved;
}

export function safeReplace(href: Parameters<typeof router.replace>[0]): boolean {
  return withLock(() => router.replace(href));
}

export function safeBack(): boolean {
  return withLock(() => {
    if (router.canGoBack()) router.back();
  }, BACK_LOCK_MS);
}
