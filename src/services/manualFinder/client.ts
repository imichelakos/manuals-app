/**
 * Ευγενικός πελάτης για την αυτόματη εύρεση: τηρεί το robots.txt, ένα αίτημα τη φορά σε κάθε ιστότοπο, και σταματά στα
 * όρια πλήθους και χρόνου. Το ίδιο το αίτημα το κάνει ο `Fetcher` (στο iPhone ο κώδικας iOS, στη μέτρηση το Node).
 */
import { gunzipSync } from 'fflate';
import { parseRobots, type Robots } from '@/domain/manualFinder/robots';

export interface Fetched { status: number; url: string; type: string; body: Uint8Array }
/** body: έως maxBytes· αν το περιεχόμενο είναι μεγαλύτερο, η αρχή του */
export type Fetcher = (url: string, o: { maxBytes: number; signal: AbortSignal }) => Promise<Fetched>;
export interface Limits { requests: number; ms: number }

export class Client {
  readonly log: string[] = [];
  private used = 0;
  private readonly dead = new Set<string>();
  private readonly robots = new Map<string, Promise<Robots>>();
  private readonly ctl = new AbortController();
  /** σταματά τον χρονομετρητή (και ό,τι τρέχει ακόμη) */
  readonly close: () => void;
  constructor(private readonly fetcher: Fetcher, private readonly limits: Limits, signal?: AbortSignal) {
    // όχι AbortSignal.any: λείπει από τα παλιότερα iOS
    const stop = () => this.ctl.abort();
    const timer = setTimeout(stop, limits.ms);
    this.close = () => { clearTimeout(timer); signal?.removeEventListener('abort', stop); stop(); };
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  }
  get requests(): number { return this.used; }
  get spent(): boolean { return this.used >= this.limits.requests || this.ctl.signal.aborted; }

  robotsOf(url: string): Promise<Robots> {
    const { origin } = new URL(url);
    let r = this.robots.get(origin);
    if (!r) {
      r = this.raw(`${origin}/robots.txt`, 1_000_000).then((x) => { if (!x) this.dead.add(origin); return parseRobots(x?.status === 200 && !/html/i.test(x.type) ? new TextDecoder().decode(x.body) : ''); });
      this.robots.set(origin, r);
    }
    return r;
  }

  /** false: ο ιστότοπος δεν υπάρχει ή δεν απαντά — δεν αξίζουν άλλα αιτήματα */
  async reachable(url: string): Promise<boolean> {
    await this.robotsOf(url);
    return !this.dead.has(new URL(url).origin);
  }
  /** ο ιστότοπος επιτρέπει αυτόματη πρόσβαση στη διεύθυνση (robots.txt) */
  async allowed(url: string): Promise<boolean> { return (await this.robotsOf(url)).allowed(url); }
  /** null: απαγορεύεται, απέτυχε ή τελείωσαν τα όρια */
  async get(url: string, maxBytes: number): Promise<Fetched | null> {
    if (!url.startsWith('https://') || !(await this.allowed(url))) { this.log.push(`robots ${url}`); return null; }
    const r = await this.raw(url, maxBytes);
    return r && r.status === 200 ? r : null;
  }
  async text(url: string, maxBytes = 8_000_000): Promise<{ url: string; text: string } | null> {
    const r = await this.get(url, maxBytes);
    if (!r) return null;
    let body = r.body;
    if (body[0] === 0x1f && body[1] === 0x8b) { try { body = gunzipSync(body); } catch { return null; } }
    return { url: r.url, text: new TextDecoder().decode(body) };
  }
  /** Δημόσιο API (όχι σελίδα): το robots.txt αφορά όσους σαρώνουν σελίδες, το API έχει τους δικούς του κανόνες χρήσης. */
  async api(url: string): Promise<unknown> {
    const r = await this.raw(url, 8_000_000);
    if (r?.status !== 200) return null;
    try { return JSON.parse(new TextDecoder().decode(r.body)); } catch { return null; }
  }
  private async raw(url: string, maxBytes: number): Promise<Fetched | null> {
    if (this.spent) return null;
    this.used++;
    try {
      const r = await this.fetcher(url, { maxBytes, signal: this.ctl.signal });
      this.log.push(`${r.status} ${url}`);
      return r.url.startsWith('https://') ? r : null;
    } catch (e) {
      this.log.push(`ERR ${url} ${(e as Error).message}`);
      return null;
    }
  }
}
