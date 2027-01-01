/** Η χώρα του χρήστη: η πρώτη περιοχή στις γλώσσες της συσκευής («el-GR» → GR). */
export const regionOf = (languages: readonly string[]): string | undefined =>
  languages.map((l) => l.split('-').find((p, i) => i > 0 && /^[A-Z]{2}$/i.test(p))?.toUpperCase()).find(Boolean);
