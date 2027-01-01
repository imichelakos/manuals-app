/** Κλίμακα άξονα ποσού: από το 0 έως έναν στρογγυλό αριθμό που χωρά το μεγαλύτερο ποσό, με μία ενδιάμεση γραμμή. */
export function niceMax(max: number): number {
  if (!(max > 0)) return 1;
  const unit = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 5, 6, 8, 10].map((k) => k * unit).find((v) => v >= max)!;
}
