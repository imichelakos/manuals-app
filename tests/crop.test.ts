import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cropSchema, dragCorner, isWhole, MIN_SIDE, moveCrop, turnRight, WHOLE } from '@/domain/crop';
import { referencedBlobs } from '@/domain/merge';
import { attachmentSchema, blobIdsOf, emptyItem, type Attachment } from '@/domain/model';

test('όρια: σύρσιμο γωνίας, χωρίς να βγαίνει από την εικόνα ή να μηδενίζεται', () => {
  const c = dragCorner(dragCorner(WHOLE, 'nw', 0.2, 0.1), 'se', -0.3, -0.4);
  assert.deepEqual(c, { turn: 0, x: 0.2, y: 0.1, w: 0.5, h: 0.5 });
  assert.deepEqual(dragCorner(c, 'ne', 9, -9), { turn: 0, x: 0.2, y: 0, w: 0.8, h: 0.6 });
  assert.deepEqual(dragCorner(c, 'sw', 9, -9), { turn: 0, x: 0.6, y: 0.1, w: MIN_SIDE, h: MIN_SIDE });
  assert.deepEqual(moveCrop(c, 9, -9), { turn: 0, x: 0.5, y: 0, w: 0.5, h: 0.5 });
});

test('όρια: τέσσερα τέταρτα γυρίζουν στο ίδιο πλαίσιο, πάντα έγκυρο', () => {
  let c = { turn: 0, x: 0.1, y: 0.3, w: 0.33, h: 0.57 };
  const first = c;
  c = turnRight(c);
  assert.deepEqual(c, { turn: 1, x: 0.13, y: 0.1, w: 0.57, h: 0.33 });
  for (let i = 0; i < 3; i++) { c = turnRight(c); cropSchema.parse(c); assert.ok(c.x + c.w <= 1 && c.y + c.h <= 1); }
  assert.deepEqual(c, first);
  assert.deepEqual([isWhole(WHOLE), isWhole(turnRight(WHOLE)), isWhole(first)], [true, false, false]);
});

test('όρια: η αρχική φωτογραφία μετρά ως αρχείο του προϊόντος (συγχρονισμός, αντίγραφο, καθάρισμα)', () => {
  const a: Attachment = attachmentSchema.parse({ id: 'att-00000001', kind: 'cover', name: 'c.jpg', mime: 'image/jpeg', size: 1, blobId: 'cut-00000001', thumbId: 'thumb-000001', addedAt: 1, origin: 'scan', original: { blobId: 'whole-000001', crop: WHOLE } });
  assert.deepEqual(blobIdsOf(a), ['cut-00000001', 'thumb-000001', 'whole-000001']);
  assert.ok(referencedBlobs([{ ...emptyItem(1), attachments: [a] }]).has('whole-000001'));
});
