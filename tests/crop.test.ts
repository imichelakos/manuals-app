import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cropSchema, dragCorner, flatSize, isUsable, isWhole, moveCrop, project, projection, turnRight, WHOLE, type Corners, type Crop } from '@/domain/crop';
import { referencedBlobs } from '@/domain/merge';
import { attachmentSchema, blobIdsOf, emptyItem } from '@/domain/model';

const near = (a: number, b: number, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≠ ${b}`);

test('όρια: κάθε γωνία κινείται μόνη της, μέσα στην εικόνα, χωρίς να διπλώνει το σχήμα', () => {
  const c = dragCorner(WHOLE, 0, 0.2, 0.1)!;
  assert.deepEqual(c.corners, [{ x: 0.2, y: 0.1 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }]);
  assert.deepEqual(dragCorner(c, 1, 5, -5)!.corners[1], { x: 1, y: 0 });
  assert.equal(dragCorner(WHOLE, 0, 0.9, 0.9), null); // πέρασε την απέναντι διαγώνιο
  assert.equal(dragCorner(WHOLE, 0, 0.97, 0), null);  // κολλητά στη διπλανή
  assert.deepEqual(moveCrop(dragCorner(WHOLE, 1, -0.5, 0)!, 9, 9).corners[1], { x: 0.5, y: 0 }); // πιάνει όλο το πλάτος: δεν κινείται
});

test('όρια: τέσσερα τέταρτα γυρίζουν στις ίδιες γωνίες', () => {
  const first: Crop = { turn: 0, corners: [{ x: 0.1, y: 0.2 }, { x: 0.8, y: 0.1 }, { x: 0.9, y: 0.95 }, { x: 0.05, y: 0.7 }] };
  let c = turnRight(first);
  assert.deepEqual(c, { turn: 1, corners: [{ x: 0.3, y: 0.05 }, { x: 0.8, y: 0.1 }, { x: 0.9, y: 0.8 }, { x: 0.05, y: 0.9 }] });
  for (let i = 0; i < 3; i++) { assert.ok(isUsable(c.corners)); c = turnRight(c); }
  assert.deepEqual(c, first);
  assert.deepEqual([isWhole(WHOLE), isWhole(turnRight(WHOLE)), isWhole(first)], [true, false, false]);
});

test('όρια: όσα αποθηκεύτηκαν ως ορθογώνιο διαβάζονται ως γωνίες', () => {
  assert.deepEqual(cropSchema.parse({ turn: 1, x: 0.25, y: 0.5, w: 0.5, h: 0.5 }), { turn: 1, corners: [{ x: 0.25, y: 0.5 }, { x: 0.75, y: 0.5 }, { x: 0.75, y: 1 }, { x: 0.25, y: 1 }] });
  assert.deepEqual(cropSchema.parse(WHOLE), WHOLE);
});

test('ίσιωμα: η προβολή πέφτει στις γωνίες', () => {
  const q: Corners = [{ x: 0.1, y: 0.2 }, { x: 0.8, y: 0.1 }, { x: 0.9, y: 0.95 }, { x: 0.05, y: 0.7 }], m = projection(q);
  [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([u, v], i) => { const p = project(m, u!, v!); near(p.x, q[i]!.x); near(p.y, q[i]!.y); });
});

test('ίσιωμα: η αναλογία του αντικειμένου βγαίνει σωστή από λοξή θέση', () => {
  // κουτί 3:2 που γέρνει σε δύο άξονες, κάμερα με εστιακή απόσταση 1400 px, φωτογραφία 2000×1500
  const W = 2000, H = 1500, f = 1400, ax = 0.6, ay = -0.5;
  const see = (X: number, Y: number) => {
    const y1 = Y * Math.cos(ax), z1 = Y * Math.sin(ax), x2 = X * Math.cos(ay) + z1 * Math.sin(ay), z2 = -X * Math.sin(ay) + z1 * Math.cos(ay) + 6;
    return { x: (f * x2) / z2 / W + 0.5, y: (f * y1) / z2 / H + 0.5 };
  };
  const q: Corners = [see(-1.5, -1), see(1.5, -1), see(1.5, 1), see(-1.5, 1)], s = flatSize(q, W, H);
  near(s.w / s.h, 1.5, 0.01);
  const whole = flatSize(WHOLE.corners, W, H); // χωρίς προοπτική: όπως είναι
  assert.deepEqual(whole, { w: W, h: H });
});

test('όρια: η αρχική φωτογραφία μετρά ως αρχείο του προϊόντος (συγχρονισμός, αντίγραφο, καθάρισμα)', () => {
  const a = attachmentSchema.parse({ id: 'att-00000001', kind: 'cover', name: 'c.jpg', mime: 'image/jpeg', size: 1, blobId: 'cut-00000001', thumbId: 'thumb-000001', addedAt: 1, origin: 'scan', original: { blobId: 'whole-000001', crop: WHOLE } });
  assert.deepEqual(blobIdsOf(a), ['cut-00000001', 'thumb-000001', 'whole-000001']);
  assert.ok(referencedBlobs([{ ...emptyItem(1), attachments: [a] }]).has('whole-000001'));
});
