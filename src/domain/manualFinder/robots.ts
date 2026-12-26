/**
 * robots.txt κατά το RFC 9309: η ομάδα του «*», ο μακρύτερος κανόνας που ταιριάζει υπερισχύει, σε ισοπαλία το Allow.
 * Σεβόμαστε ό,τι ζητά ο ιστότοπος: σελίδα ή αρχείο που απαγορεύεται δεν ανοίγεται αυτόματα.
 */
export interface Robots { sitemaps: string[]; allowed: (url: string) => boolean }

const toRegex = (path: string) => {
  const end = path.endsWith('$');
  const body = (end ? path.slice(0, -1) : path).split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
  return new RegExp(`^${body}${end ? '$' : ''}`);
};

export function parseRobots(txt: string): Robots {
  const sitemaps: string[] = [];
  const rules: { allow: boolean; len: number; re: RegExp }[] = [];
  let agents: string[] = [];
  let inRules = false;
  for (const raw of txt.slice(0, 500_000).split(/\r?\n/)) {
    const m = raw.replace(/#.*/, '').match(/^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i);
    if (!m) continue;
    const [key, value] = [m[1]!.toLowerCase(), m[2]!];
    if (key === 'sitemap') { if (value) sitemaps.push(value); continue; }
    if (key === 'user-agent') {
      if (inRules) { agents = []; inRules = false; }
      agents.push(value.toLowerCase());
    } else if (key === 'allow' || key === 'disallow') {
      inRules = true;
      if (value && agents.includes('*')) rules.push({ allow: key === 'allow', len: value.length, re: toRegex(value) });
    }
  }
  return {
    sitemaps: [...new Set(sitemaps)],
    allowed: (url) => {
      let path: string;
      try { const u = new URL(url); path = u.pathname + u.search; } catch { return false; }
      const hits = rules.filter((r) => r.re.test(path)).sort((a, b) => b.len - a.len || Number(b.allow) - Number(a.allow));
      return hits[0]?.allow ?? true;
    },
  };
}
