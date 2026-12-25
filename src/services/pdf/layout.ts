/** Αναδίπλωση κειμένου για το PDF: καθαρή συνάρτηση, το πλάτος το δίνει ο καλών (γραμματοσειρά). */
export function wrapText(text: string, maxWidth: number, widthOf: (s: string) => number): string[] {
  const out: string[] = [];
  for (const paragraph of text.replace(/\r\n?/g, '\n').split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const joined = line ? `${line} ${word}` : word;
      if (widthOf(joined) <= maxWidth) { line = joined; continue; }
      if (line) out.push(line);
      line = '';
      // λέξη πιο πλατιά από τη στήλη (σειριακός, διεύθυνση, γλώσσα χωρίς κενά): κόβεται σε χαρακτήρες
      for (const ch of word) {
        if (line && widthOf(line + ch) > maxWidth) { out.push(line); line = ch; } else line += ch;
      }
    }
    out.push(line);
  }
  return out;
}

/** Διαστάσεις που χωρούν σε πλαίσιο με ίδιες αναλογίες, χωρίς μεγέθυνση. */
export function fitInside(w: number, h: number, maxW: number, maxH: number): { width: number; height: number } {
  const k = Math.min(1, maxW / w, maxH / h);
  return { width: w * k, height: h * k };
}
