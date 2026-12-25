/** Νόμισμα παραστατικού (domain/currency). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currenciesIn, hasMoney } from '@/domain/currency';
import { checkReceipt } from '@/domain/receiptHints';

test('νόμισμα από κωδικό ή σύμβολο δίπλα σε ποσό', () => {
  const cases: [string, string][] = [
    ['SUMA PLN 2 899,99', 'PLN'], ['Razem 2 899,99 zł', 'PLN'], ['Total £499.00', 'GBP'], ['Celkem 12 999 Kč', 'CZK'], ['Összesen 129 900 Ft', 'HUF'],
    ['Total 1.299,50 lei', 'RON'], ['ИТОГ 45 999,90 ₽', 'RUB'], ['ИТОГО 45 999,90 руб.', 'RUB'], ['TOTAL R$ 1.299,50', 'BRL'], ['TOPLAM 1.299,50 TL', 'TRY'],
    ['Total CHF 1299.50', 'CHF'], ['ΣΥΝΟΛΟ ΕΥΡΩ 524,00', 'EUR'], ['TOTAL TTC 1 299,50 €', 'EUR'], ['US$ 499.00', 'USD'],
  ];
  for (const [text, code] of cases) assert.deepEqual(currenciesIn(text, 'EUR'), [code], text);
});

test('διφορούμενο σύμβολο: το νόμισμα του χρήστη αν ταιριάζει, ο κωδικός αν γράφεται, αλλιώς όλα', () => {
  assert.deepEqual(currenciesIn('Total $499.00', 'CAD'), ['CAD']);
  assert.deepEqual(currenciesIn('Total $499.00', 'EUR'), ['USD', 'CAD', 'AUD']);
  assert.deepEqual(currenciesIn('Item $499.00\nTax $30.00\nTotal $529.00\nPaid 529.00 CAD', 'EUR'), ['CAD']);
  assert.deepEqual(currenciesIn('Summa 1 299 kr', 'SEK'), ['SEK']);
});

test('όχι νόμισμα: λέξεις και κωδικοί χωρίς ποσό δίπλα, κείμενο χωρίς σύμβολο', () => {
  for (const text of ['ΣΥΝΟΛΟ 524,00', 'TRY AGAIN', 'Installation: allow 3 krone', 'NRD4482913X', '']) assert.deepEqual(currenciesIn(text, 'EUR'), [], text);
});

test('ένα σκόρπιο άλλο σύμβολο δεν αλλάζει το νόμισμα', () => {
  assert.deepEqual(currenciesIn('A 10,00 €\nB 20,00 €\nΣΥΝΟΛΟ 30,00 €\nΔώρο αξίας $5', 'EUR'), ['EUR']);
});

test('ποσό με νόμισμα εκτός ευρώ μετρά ως σημάδι παραστατικού', () => {
  assert.equal(checkReceipt('Sklep AGD\n05-11-2026\nSUMA PLN 2 899,99', '2026-12-25').likely, true);
  assert.equal(checkReceipt('Магазин\n05.11.2026\nИТОГ 45 999,90 ₽', '2026-12-25').likely, true);
  assert.equal(checkReceipt('Rev. 05.11.2026, 230 V, 6 ft cable', '2026-12-25').likely, false);
  assert.equal(hasMoney('12,50 eur'.toUpperCase()), true);
});
