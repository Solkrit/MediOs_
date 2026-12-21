import { patientName } from '../../patientCrm/patientData.js';
import { dateLabel, eventsForDay, statusLabel, timeLabel } from '../schedulingData.js';
import { appointmentsInSlot, appointmentResources, calendarSlots } from '../calendarPresentation.js';

export default function CalendarView({ view, date, days, appointments, onSelect, onNavigate }) {
  const title = view === 'month'
    ? new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })
    : view === 'week' ? `${dateLabel(days[0])} – ${dateLabel(days[6])}`
      : new Date(`${date}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const times = calendarSlots(appointments, days);
  const eventButton = (appointment, compact = false) => <button type="button" key={appointment.id}
    className={`${compact ? 'appointment-block' : 'appointment-card'} ${appointment.status === 'COMPLETED' ? 'completed' : ''} ${appointment.status.toLowerCase()}`}
    aria-label={`Open appointment for ${patientName(appointment.patient)} at ${timeLabel(appointment.startAt)}`}
    onClick={() => onSelect(appointment.id)}>
    <div><strong>{patientName(appointment.patient)}</strong><span>{appointmentResources(appointment, 'DOCTOR') || 'No doctor resource'}</span></div>
    <div><span>{timeLabel(appointment.startAt)} – {timeLabel(appointment.endAt)} IST</span><span>{appointmentResources(appointment, 'ROOM') || 'No room resource'}</span></div>
    <span className="appointment-status">{statusLabel(appointment.status)}</span>
  </button>;
  return <section className="calendar-card" aria-label={`${view} appointment calendar`}>
    <div className="calendar-header"><button className="calendar-arrow" aria-label="Previous period" onClick={() => onNavigate(-1)}>←</button><h2>{title}</h2><button className="calendar-arrow" aria-label="Next period" onClick={() => onNavigate(1)}>→</button></div>
    {view === 'month' ? <div className="month-grid">
      {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => <div className="month-day-name" key={day}>{day}</div>)}
      {days.map(day => <div key={day} className={`month-day ${day.slice(0, 7) !== date.slice(0, 7) ? 'outside-month' : ''}`}><strong>{Number(day.slice(-2))}</strong>
        {eventsForDay(appointments, day).map(appointment => <button type="button" className="month-appointment" key={appointment.id} onClick={() => onSelect(appointment.id)}>{timeLabel(appointment.startAt)} {patientName(appointment.patient)}</button>)}
      </div>)}
    </div> : view === 'week' ? <div className="week-calendar">
      <div className="week-time-column"><div className="week-header-cell">Time (IST)</div>{times.map(time => <div key={time} className="week-time-cell">{time}</div>)}</div>
      {days.map(day => <div key={day} className="week-day-column"><div className="week-header-cell">{new Date(`${day}T12:00:00+05:30`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', timeZone: 'Asia/Kolkata' })}</div>
        {times.map(time => <div key={time} className="week-slot">{appointmentsInSlot(appointments, day, time).map(appointment => eventButton(appointment, true))}</div>)}
      </div>)}
    </div> : <div className="day-calendar">{times.map(time => <div className="day-time-row" key={time}><div className="day-time">{time}</div><div className="day-slot">{appointmentsInSlot(appointments, date, time).map(appointment => eventButton(appointment))}</div></div>)}</div>}
    {!appointments.length && <p className="scheduling-state">No appointments in this date range.</p>}
  </section>;
}
