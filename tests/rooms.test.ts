import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addRooms, emptyFloor, unplacedRooms } from '@/domain/floor';
import { coverageOf } from '@/domain/coverage';
import { emptyItem, type Item } from '@/domain/model';
import { roomLabeler, roomNames, sameRoom } from '@/domain/rooms';
import { buildIndex, facets, NO_FILTERS, search } from '@/domain/search';

const item = (p: Partial<Item>): Item => ({ ...emptyItem(1), ...p });

test('χώροι: τόνοι, κεφαλαία και κενά δεν φτιάχνουν δεύτερο χώρο', () => {
  assert.ok(sameRoom(' κουζινα', 'Κουζίνα') && sameRoom('ΥΠΝΟΔΩΜΑΤΙΟ  1', 'Υπνοδωμάτιο 1') && sameRoom('Küche', 'kuche') && !sameRoom('Υπνοδωμάτιο 1', 'Υπνοδωμάτιο 2'));
  assert.deepEqual(roomNames(['κουζινα', 'ΚΟΥΖΙΝΑ', 'Κουζίνα', '', 'Σαλόνι']), ['Κουζίνα', 'Σαλόνι']);
});

test('χώροι: πρώτα η γραφή του χάρτη, μετά η πιο συχνή', () => {
  assert.equal(roomLabeler(['Κουζινα'], ['Κουζίνα', 'Κουζίνα'])('κουζίνα'), 'Κουζινα');
  assert.equal(roomLabeler(['κουζίνα', 'κουζίνα', 'Κουζίνα'])('ΚΟΥΖΙΝΑ'), 'κουζίνα');
  assert.equal(roomLabeler([])('  Νέος   χώρος '), 'Νέος χώρος');
});

test('χώροι: χάρτης, αξία και φίλτρο βλέπουν έναν χώρο', () => {
  const items = [item({ id: 'a', name: 'Α', room: 'Κουζίνα', purchase: { price: 100 } }), item({ id: 'b', name: 'Β', room: 'κουζινα ', purchase: { price: 50 } })];
  const rooms = addRooms([], ['Κουζίνα', 'κουζινα']);
  assert.equal(rooms.length, 1);
  assert.deepEqual(unplacedRooms(items.map((i) => i.room), [{ ...emptyFloor(1), rooms }]), []);
  assert.deepEqual(coverageOf(items, [], [], '2027-01-01').rooms, [{ room: 'Κουζίνα', count: 2, amount: 150 }]);
  const index = buildIndex(items, { compare: (a, b) => a.localeCompare(b, 'el'), label: (s) => s }), p = { query: '', filters: { ...NO_FILTERS, rooms: ['ΚΟΥΖΙΝΑ'] }, today: '2027-01-01' };
  assert.equal(search(index, { ...p, sort: 'name' }).length, 2);
  assert.deepEqual([...facets(index, p).rooms], [['Κουζίνα', 2]]);
});
