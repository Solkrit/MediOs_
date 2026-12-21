import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appointmentsInSlot, appointmentResources, calendarSlots } from '../src/features/scheduling/calendarPresentation.js';


const event = (id, start, end) => ({ id, startAt: start, endAt: end });
test('restored time rows retain concurrent and off-grid starts once each', () => {
  const appointments = [event('a', '2026-12-21T09:00:00+05:30', '2026-12-21T09:30:00+05:30'), event('b', '2026-12-21T09:15:00+05:30', '2026-12-21T10:00:00+05:30')];
  const rows = calendarSlots(appointments, ['2026-12-21']);
  assert.deepEqual(appointmentsInSlot(appointments, '2026-12-21', '09:00').map(a => a.id), ['a', 'b']);
  assert.deepEqual(rows.flatMap(time => appointmentsInSlot(appointments, '2026-12-21', time).map(a => a.id)), ['a', 'b']);
});
test('weekend and overnight appointments appear on their actual IST dates', () => {
  const appointments = [event('night', '2026-12-26T23:45:00+05:30', '2026-12-27T00:30:00+05:30')];
  assert.ok(calendarSlots(appointments, ['2026-12-26', '2026-12-27']).includes('23:30'));
  assert.deepEqual(appointmentsInSlot(appointments, '2026-12-26', '23:30').map(a => a.id), ['night']);
  assert.deepEqual(appointmentsInSlot(appointments, '2026-12-27', '00:00').map(a => a.id), ['night']);
  assert.deepEqual(appointmentsInSlot(appointments, '2026-12-28', '00:00'), []);
});
test('calendar labels use recorded resource types without inventing departments', () => {
  const appointment = { resources: [{ resource: { type: 'DOCTOR', name: 'Doctor A' } }, { resource: { type: 'ROOM', name: 'Room 101' } }] };
  assert.equal(appointmentResources(appointment, 'DOCTOR'), 'Doctor A');
  assert.equal(appointmentResources(appointment, 'DEPARTMENT'), '');
});
