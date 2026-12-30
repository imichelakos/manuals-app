/** Κατάλογος CSV στη μορφή της γλώσσας του χρήστη (domain/csv), έτοιμος για αποθήκευση ή αποστολή. */
import { toCsv, type CsvCell } from '@/domain/csv';
import { locale } from '@/i18n';

const decimalComma = () => new Intl.NumberFormat(locale()).format(1.5).includes(',');
export const csvBlob = (rows: CsvCell[][]): Blob => new Blob([toCsv(rows, decimalComma())], { type: 'text/csv;charset=utf-8' });
