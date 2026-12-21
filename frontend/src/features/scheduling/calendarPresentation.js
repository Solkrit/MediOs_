import { eventsForDay } from './schedulingData.js';

// Keep half-hour rows while retaining concurrent, overnight and off-grid events.
export function calendarSlots(appointments, days) {
  let first = 540, last = 990;
  for (const day of days) {
    const start = Date.parse(`${day}T00:00:00+05:30`);
    for (const event of eventsForDay(appointments, day)) {
      const slot = Math.floor(Math.max(0, (Date.parse(event.startAt) - start) / 60000) / 30) * 30;
      first = Math.min(first, slot); last = Math.max(last, slot);
    }
  }
  return Array.from({ length: (last - first) / 30 + 1 }, (_, i) => {
    const minute = first + i * 30;
    return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
  });
}

export function appointmentsInSlot(appointments, day, time) {
  const start = Date.parse(`${day}T00:00:00+05:30`);
  const [hour, minute] = time.split(':').map(Number);
  return eventsForDay(appointments, day)
    .filter(event => Math.floor(Math.max(0, (Date.parse(event.startAt) - start) / 60000) / 30) * 30 === hour * 60 + minute)
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
}

export function appointmentResources(appointment, type) {
  return (appointment.resources || []).filter(link => link.resource?.type === type).map(link => link.resource.name).join(', ');
}
