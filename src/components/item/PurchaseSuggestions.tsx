/** Προτάσεις του παραστατικού για ένα πεδίο της αγοράς· ίδιες στην ανάγνωση και στη φόρμα. */
import { updateItem } from '@/data/library';
import { lastCurrency, useSettings } from '@/data/settings';
import { purchaseCurrency } from '@/domain/currency';
import type { Item } from '@/domain/model';
import type { ReceiptFields } from '@/domain/receiptFields';
import { fmtDate, t } from '@/i18n';
import { amountText, FieldSuggestions, pricesIn } from './ReceiptReading';

export type PurchaseField = 'date' | 'store' | 'price';

export function PurchaseSuggestions({ item, receipt, field }: { item: Item; receipt?: ReceiptFields; field: PurchaseField }) {
  const settings = useSettings();
  if (!receipt) return null;
  const put = (purchase: Partial<Item['purchase']>) => void updateItem(item.id, (c) => ({ ...c, purchase: { ...c.purchase, ...purchase } }));
  if (field === 'date') return <FieldSuggestions field={t('Ημερομηνία αγοράς')} values={receipt.dates} current={item.purchase.date} text={fmtDate} onPick={(date) => put({ date })} />;
  if (field === 'store') return <FieldSuggestions field={t('Κατάστημα')} values={receipt.stores} current={item.purchase.store} onPick={(store) => put({ store })} />;
  const prices = pricesIn(receipt.prices, receipt.currencies, purchaseCurrency(item.purchase, lastCurrency(settings)));
  return <FieldSuggestions field={t('Τιμή')} values={prices.map((p) => p.text)} current={item.purchase.price === undefined ? undefined : amountText(item.purchase.price)}
    onPick={(text) => { const p = prices.find((x) => x.text === text)!; put({ price: p.price, currency: p.currency }); }} />;
}
