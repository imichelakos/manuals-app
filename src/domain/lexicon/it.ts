import type { Lexicon } from './types';

/** Ιταλικά: μόνο όσα χρειάζονται τα παραστατικά· συμπληρώνεται όταν έρθει η σειρά της γλώσσας. */
export const it: Lexicon = {
  receipt: {
    document: ['SCONTRINO', 'RICEVUTA', 'FATTURA', 'TOTALE', 'IMPORTO', 'IVA'],
    tax: ['IVA'],
    company: ['SRL', 'SPA'],
    notStore: ['FATTURA'],
    sku: ['COD(?:ICE)?\\.?\\s?(?:ART(?:ICOLO)?|PRODOTTO)'],
    protection: ['GARANZIA', 'ASSICURAZIONE', 'PROTEZIONE'],
    service: ['SPEDIZIONE', 'SCONTO', 'CONSEGNA', 'TRASPORTO'],
    header: ['descrizione', 'quantita', 'qta', 'prezzo', 'prezzo unitario', 'importo', 'totale', 'codice', 'iva'],
  },
  categories: {
    collectible: ['gioiello', 'gioielli', 'scultura', 'orologio da polso', 'francobolli'],
  },
  columns: {
    name: ['nome', 'articolo', 'prodotto', 'oggetto'],
    brand: ['marca', 'produttore'],
    model: ['modello'],
    serial: ['numero di serie', 'matricola'],
    category: ['categoria'],
    room: ['stanza', 'posizione', 'luogo'],
    tags: ['etichette'],
    date: ['data di acquisto', 'data acquisto'],
    store: ['negozio', 'acquistato da', 'venditore'],
    price: ['prezzo', 'prezzo di acquisto'],
    value: ['valore', 'valore di sostituzione'],
    currency: ['valuta'],
    warrantyUntil: ['scadenza garanzia', 'garanzia fino al'],
    quantity: ['quantita'],
    notes: ['descrizione', 'commenti'],
  },
};
