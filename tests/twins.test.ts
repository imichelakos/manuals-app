import assert from 'node:assert/strict';
import { test } from 'node:test';
import { referencedBlobs } from '@/domain/merge';
import { emptyItem, type Attachment, type Item } from '@/domain/model';
import { isTwin, manualSharing } from '@/domain/twins';

const pdf = (id: string): Attachment => ({ id, kind: 'manual', name: 'm.pdf', mime: 'application/pdf', size: 9, blobId: `blob-${id}`, addedAt: 1, origin: 'download' });
const ir = (p: Partial<Item> = {}): Item => ({ ...emptyItem(1), brand: 'Shelly', model: 'IR Controller Gen4', ...p });

test('ίδια προϊόντα: μάρκα και μοντέλο, ή SKU· ποτέ μόνο η μάρκα ή κενά πεδία', () => {
  assert.ok(isTwin(ir(), ir({ brand: 'SHELLY', model: 'IR-Controller Gen4', name: 'Σαλόνι' })));
  assert.ok(isTwin(ir({ model: '', sku: '66362111656285' }), ir({ brand: '', sku: '66362111656285' })));
  const same = ir();
  for (const [a, b] of [[same, same], [ir(), ir({ model: 'Plug M Gen3' })], [ir({ model: 'A', sku: '1001' }), ir({ model: 'B', sku: '1001' })], [ir(), ir({ brand: 'Acme' })], [ir({ model: '' }), ir({ model: '' })], [ir({ brand: '' }), ir({ brand: '' })]] as const) assert.equal(isTwin(a, b), false);
});

test('εγχειρίδιο: πάει σε όσα ίδια δεν έχουν, ή έρχεται από ένα που έχει — ένα αρχείο για όλα', () => {
  const a = ir({ attachments: [pdf('a')] }), b = ir(), c = ir({ attachments: [pdf('c')] }), other = ir({ model: 'X' });
  const given = manualSharing(a, [a, b, c, other], 5);
  assert.deepEqual(given.map((g) => [g.itemId, g.attachments.map((x) => x.blobId)]), [[b.id, ['blob-a']]]);
  assert.notEqual(given[0]!.attachments[0]!.id, 'a');
  assert.deepEqual(manualSharing(b, [b, other, a]).map((g) => [g.itemId, g.attachments[0]!.blobId]), [[b.id, 'blob-a']]);
  assert.deepEqual(manualSharing(other, [a, b, c, other]), []);
  const withCopy = { ...b, attachments: given[0]!.attachments };
  assert.deepEqual([...referencedBlobs([a, withCopy])], ['blob-a']);
  assert.ok(referencedBlobs([{ ...a, attachments: [] }, withCopy]).has('blob-a')); // έφυγε από τη μία καρτέλα: το αρχείο χρειάζεται ακόμη
});
