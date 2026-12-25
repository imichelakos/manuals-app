/**
 * Ταίριασμα κωδικού μοντέλου με διεύθυνση ή κείμενο, ανεξάρτητα από διαχωριστικά και κεφαλαία:
 * «WWB360 WCS» ↔ «…-frontlader-wwb360-wcs-…», «HD9285/90» ↔ «HD9285_90».
 */
export type ModelMatch = 'none' | 'prefix' | 'exact';

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const decode = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

/**
 * exact: ολόκληρος ο κωδικός. prefix: ακολουθούν γράμματα, δηλαδή κατάληξη χώρας ή έκδοσης («…GB» ↔ «…GBU1»). Αν ακολουθεί
 * ψηφίο αμέσως μετά από ψηφίο είναι άλλο μοντέλο («AX5» ≠ «AX55») και δεν ταιριάζει.
 */
export function modelMatcher(model: string): (text: string) => ModelMatch {
  // «Pop+» είναι άλλο προϊόν από το «Pop»: το + ζητείται, γραμμένο ως «plus» ή «+»
  const parts = model.normalize('NFKD').toLowerCase().replace(/\+/g, ' plus ').match(/[a-z0-9]+/g) ?? [];
  const chars = parts.join('');
  // πολύ σύντομο ή χωρίς ψηφίο: μόνο ολόκληρο, ποτέ ως αρχή άλλης λέξης
  if (chars.length < 2) return () => 'none';
  const body = [...chars].map(esc).join('[^a-z0-9]?');
  const re = new RegExp(`(?<![a-z0-9])${body}(?![a-z0-9]*[a-z0-9])`, 'i');
  const loose = chars.length >= 5 && /\d/.test(chars) ? new RegExp(`(?<![a-z0-9])${body}(?=[a-z])`, 'i') : null;
  return (text) => {
    const s = decode(text).replace(/\+(?![a-z0-9])/gi, ' plus');
    return re.test(s) ? 'exact' : loose?.test(s) ? 'prefix' : 'none';
  };
}

/** Ο κωδικός όπως τον έγραψε ο χρήστης και, αν έχει κατάληξη μετά από «/», και χωρίς αυτήν («HD9285/90» → «HD9285»). */
export function modelVariants(model: string): string[] {
  const m = model.trim();
  const base = m.split('/')[0]!.trim();
  return [...new Set([m, ...(base.length >= 5 && /\d/.test(base) ? [base] : [])])].filter(Boolean);
}
