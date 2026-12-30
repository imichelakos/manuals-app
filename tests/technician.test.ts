import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTechnician, parseRecord } from '@/domain/records';
import { emptyTask } from '@/domain/task';
import { currentTechnicians, emptyTechnician, findTechnician, technicianFields, technicianNames, techniciansOf } from '@/domain/technician';

const nikos = { ...emptyTechnician(1), name: 'Νίκος Παππάς', phone: '210 123 4567' };

test('τεχνικοί: παλιά εργασία με ένα όνομα· ο πρώτος μένει και στα παλιά πεδία', () => {
  const old = { ...emptyTask(1), title: 'Αντλία', technician: 'Μαρία', phone: '69' };
  assert.deepEqual(techniciansOf(old), [{ name: 'Μαρία', phone: '69' }]);
  assert.deepEqual(techniciansOf({ ...emptyTask(1) }), []);
  const next = { ...old, ...technicianFields([{ name: 'Α', phone: '1' }, { name: 'Β', phone: '2' }]) };
  assert.deepEqual([next.technician, next.phone, techniciansOf(next).length], ['Α', '1', 2]);
  assert.deepEqual(techniciansOf({ ...old, ...technicianFields([]) }), []); // αφαίρεση όλων: δεν ξαναγυρνά ο παλιός
  assert.ok(parseRecord(next));
});

test('τεχνικοί: στοιχεία από τον κατάλογο· όποιος σβήστηκε μένει στο ιστορικό', () => {
  const t = { ...emptyTask(1), ...technicianFields([{ id: nikos.id, name: 'Νίκος', phone: '' }, { name: 'Εύα', phone: '7' }]) };
  assert.equal(technicianNames(t, [nikos]), 'Νίκος Παππάς, Εύα');
  assert.equal(currentTechnicians(t, [nikos])[0]!.phone, '210 123 4567');
  assert.equal(technicianNames(t, []), 'Νίκος, Εύα');
});

test('τεχνικοί: ο ίδιος άνθρωπος δεν μπαίνει δύο φορές στον κατάλογο', () => {
  assert.equal(findTechnician({ name: ' νικος  παππας', phone: '' }, [nikos])?.id, nikos.id);
  assert.equal(findTechnician({ name: 'Νίκος Παππάς', phone: '2101234567' }, [nikos])?.id, nikos.id);
  assert.equal(findTechnician({ name: 'Νίκος Παππάς', phone: '6900000000' }, [nikos]), undefined); // συνονόματος
  assert.equal(findTechnician({ name: '', phone: '2101234567' }, [nikos]), undefined);
  assert.ok(isTechnician(parseRecord(nikos)!));
});
