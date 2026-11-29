/** Limitatore semplice in memoria: al massimo `max` eventi per chiave in `windowMs`. */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  private readonly windowMs: number;
  private readonly max: number;

  constructor(windowMs: number, max: number) {
    this.windowMs = windowMs;
    this.max = max;
  }

  allow(key: string, now: number): boolean {
    const list = (this.hits.get(key) ?? []).filter((time) => now - time < this.windowMs);
    if (list.length >= this.max) {
      this.hits.set(key, list);
      return false;
    }
    list.push(now);
    this.hits.set(key, list);
    if (this.hits.size > 10_000) this.prune(now);
    return true;
  }

  private prune(now: number): void {
    for (const [key, list] of this.hits) {
      if (list.every((time) => now - time >= this.windowMs)) this.hits.delete(key);
    }
  }
}
