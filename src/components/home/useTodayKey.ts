import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { isoDateFor } from '../../lib/dateGroup';

export function useTodayKey(): string {
  const [key, setKey] = useState(() => isoDateFor(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const sync = () => setKey(isoDateFor(new Date()));
    const schedule = () => {
      const now = new Date();
      const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
      timer = setTimeout(() => {
        sync();
        schedule();
      }, next.getTime() - now.getTime());
    };
    schedule();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') sync();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);

  return key;
}
