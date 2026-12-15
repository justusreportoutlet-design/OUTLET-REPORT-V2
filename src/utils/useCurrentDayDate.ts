import { useEffect, useState } from 'react';
import { getTodayDateISO } from './analytics';

/**
 * Returns a Date instance representing the current calendar day.
 * Automatically updates whenever the local calendar date changes (at midnight,
 * on window focus, tab visibility restore, or periodic check).
 */
export function useCurrentDayDate(): Date {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const syncIfDayChanged = () => {
      const current = new Date();
      const currentISO = getTodayDateISO(current);
      setNow((prev) =>
        getTodayDateISO(prev) === currentISO ? prev : current,
      );
    };

    const scheduleMidnightTick = () => {
      const d = new Date();
      const nextMidnight = new Date(
        d.getFullYear(),
        d.getMonth(),
        d.getDate() + 1,
        0,
        0,
        1,
      );
      const msUntilMidnight = Math.max(1000, nextMidnight.getTime() - d.getTime());
      return window.setTimeout(() => {
        syncIfDayChanged();
        midnightTimer = scheduleMidnightTick();
      }, msUntilMidnight);
    };

    let midnightTimer = scheduleMidnightTick();
    const intervalId = window.setInterval(syncIfDayChanged, 15000);
    window.addEventListener('focus', syncIfDayChanged);
    document.addEventListener('visibilitychange', syncIfDayChanged);

    return () => {
      window.clearTimeout(midnightTimer);
      window.clearInterval(intervalId);
      window.removeEventListener('focus', syncIfDayChanged);
      document.removeEventListener('visibilitychange', syncIfDayChanged);
    };
  }, []);

  return now;
}
