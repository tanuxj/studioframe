/**
 * A small fixed-window limiter kept in memory. It slows down guessing on public (token) links; it is per server
 * process, so with several processes the real limit is the number of processes times `limit`. The tokens themselves
 * are 256-bit random values, so this is a second line of defence, not the only one.
 */
export type Limiter = { hit(key: string, now?: number): boolean };

export function createLimiter(limit: number, windowMs: number): Limiter {
  const windows = new Map<string, { start: number; count: number }>();
  let lastSweep = 0;
  return {
    /** Returns false when the caller is over the limit for this window. */
    hit(key, now = Date.now()) {
      if (now - lastSweep > windowMs) {
        lastSweep = now;
        for (const [k, w] of windows) if (now - w.start >= windowMs) windows.delete(k);
      }
      const w = windows.get(key);
      if (!w || now - w.start >= windowMs) {
        windows.set(key, { start: now, count: 1 });
        return true;
      }
      w.count += 1;
      return w.count <= limit;
    },
  };
}
