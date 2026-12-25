/**
 * Μοντέλο που δεν υπάρχει πια στα sitemaps (αποσύρθηκε από τον κατάλογο), αλλά η σελίδα του μένει: η διεύθυνσή του
 * φτιάχνεται από τη διεύθυνση ενός συγγενικού μοντέλου, «…/WGG244120» → «…/WGG244F40». Είναι υπόθεση: πρέπει να
 * ελεγχθεί ότι η σελίδα υπάρχει και αφορά το μοντέλο.
 */
/** τόσοι ίδιοι χαρακτήρες στην αρχή για να θεωρηθούν δύο κωδικοί συγγενικοί */
const MIN_SHARED = 4;

export interface Sibling { url: string; /** ίδιοι χαρακτήρες στην αρχή των δύο κωδικών */ shared: number }

export function siblingUrl(url: string, model: string): Sibling | null {
  // μόνο κωδικοί που γράφονται αυτούσιοι σε διεύθυνση, με γράμματα και ψηφία
  if (!/^(?=.*\d)(?=.*[a-z])[a-z0-9-]{5,}$/i.test(model)) return null;
  const at = url.lastIndexOf('/') + 1;
  const code = url.slice(at);
  if (!/^(?=.*\d)[a-z0-9-]{5,}$/i.test(code) || Math.abs(code.length - model.length) > 3) return null;
  let shared = 0;
  while (shared < code.length && code[shared]!.toLowerCase() === model[shared]?.toLowerCase()) shared++;
  if (shared < MIN_SHARED) return null;
  return { url: url.slice(0, at) + (code === code.toLowerCase() ? model.toLowerCase() : model), shared };
}
