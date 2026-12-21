import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupBedRooms, bedAppearance } from '../src/features/departments/ipd/bedPresentation.js';

test('compact wards and rooms never combine identical names in different branches', () => {
  const beds = [{ id: 'one', branchId: 'a', branch: { name: 'Branch A' }, wardName: 'General', roomNumber: '101', bedNumber: 'A' }, { id: 'two', branchId: 'b', branch: { name: 'Branch B' }, wardName: 'General', roomNumber: '101', bedNumber: 'A' }];
  const groups = groupBedRooms(beds);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].rooms.get('101').map(b => b.id), ['one']);
  assert.deepEqual(groups[1].rooms.get('101').map(b => b.id), ['two']);
  assert.equal('floor' in groups[0], false);
  assert.equal(beds[0].wardName, 'General');
  assert.equal(bedAppearance('MAINTENANCE'), 'cleaning');
});
