import test from 'node:test';
import assert from 'node:assert/strict';
import { addRooms, canPlace, COLS, emptyFloor, placeRoom, rowsOf, unplacedRooms } from '@/domain/floor';
import { isFloor, parseRecord } from '@/domain/records';

test('χάρτης: νέοι χώροι στην πρώτη ελεύθερη θέση, χωρίς διπλούς και χωρίς επικάλυψη', () => {
  const rooms = addRooms([], ['Κουζίνα', 'Σαλόνι', 'Μπάνιο', 'Κουζίνα', '']);
  assert.deepEqual(rooms.map((r) => [r.name, r.x, r.y]), [['Κουζίνα', 0, 0], ['Σαλόνι', 3, 0], ['Μπάνιο', 0, 2]]);
  assert.equal(rowsOf(rooms), 4);
  for (const r of rooms) assert.ok(canPlace(rooms, r.name, r));
  const full = addRooms([], Array.from({ length: 60 }, (_, i) => `Χ${i}`));
  assert.equal(full.length, 40); // 2 ανά γραμμή × 20: όσοι δεν χωρούν παραλείπονται, δεν πέφτουν πάνω σε άλλους
});

test('χάρτης: μετακίνηση και μέγεθος μόνο όπου χωρά', () => {
  const rooms = addRooms([], ['Α', 'Β']);
  assert.equal(placeRoom(rooms, 'Β', { x: 2, y: 0, w: 3, h: 2 }), rooms);            // πάνω στον Α
  assert.equal(placeRoom(rooms, 'Β', { x: 4, y: 0, w: 3, h: 2 }), rooms);            // έξω από το πλέγμα
  assert.equal(placeRoom(rooms, 'Β', { x: 3, y: 0, w: 0, h: 2 }), rooms);
  const moved = placeRoom(rooms, 'Β', { x: 0, y: 2, w: COLS, h: 1 });
  assert.deepEqual(moved[1], { name: 'Β', x: 0, y: 2, w: COLS, h: 1 });
  assert.deepEqual(moved[0], rooms[0]);
});

test('χάρτης: χώροι που λείπουν, σχήμα εγγραφής', () => {
  const f = { ...emptyFloor(1), name: 'Ισόγειο', rooms: addRooms([], ['Μπάνιο']) };
  assert.deepEqual(unplacedRooms(['Μπάνιο ', 'Σαλόνι', '', 'Σαλόνι'], [f]), ['Σαλόνι']);
  const p = parseRecord(f);
  assert.ok(p && isFloor(p));
  assert.equal(parseRecord({ ...f, rooms: [{ name: 'Α', x: COLS, y: 0, w: 1, h: 1 }] }), null);
});
