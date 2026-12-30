import type { Lexicon } from './types';

/** Γερμανικά: μόνο όσα χρειάζονται τα παραστατικά· συμπληρώνεται όταν έρθει η σειρά της γλώσσας. */
export const de: Lexicon = {
  receipt: {
    document: ['QUITTUNG', 'RECHNUNG', 'KASSENBON', 'BELEG', 'MWST', 'UST', 'SUMME', 'GESAMT', 'BETRAG'],
    total: ['SUMME', 'GESAMT'],
    tax: ['MWST'],
    company: ['GMBH'],
    notStore: ['RECHNUNG'],
  },
  categories: {
    collectible: ['gemalde', 'schmuck', 'skulptur', 'armbanduhr', 'antiquitat', 'briefmarken'],
  },
  columns: {
    name: ['bezeichnung', 'artikel', 'gegenstand', 'produkt'],
    brand: ['marke', 'hersteller'],
    model: ['modell'],
    serial: ['seriennummer', 'serien nr'],
    category: ['kategorie'],
    room: ['raum', 'zimmer', 'standort', 'ort'],
    tags: ['schlagworter'],
    date: ['kaufdatum', 'gekauft am'],
    store: ['handler', 'geschaft', 'gekauft bei'],
    price: ['preis', 'kaufpreis'],
    value: ['wert', 'wiederbeschaffungswert', 'neuwert'],
    currency: ['wahrung'],
    warrantyUntil: ['garantie bis', 'garantieende'],
    quantity: ['menge', 'anzahl'],
    notes: ['notizen', 'beschreibung', 'bemerkungen'],
  },
};
