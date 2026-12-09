/* Small shared helpers with no home of their own.

   The trip timezone is fixed-offset, America/Cancun is UTC-5 all year, so
   the date helpers work from the venue's calendar day rather than from
   whatever day it happens to be where the reader is standing. */

// ------------------------------------------------------------------ dates
// The trip timezone is fixed-offset (America/Cancun is UTC-5 all year), so
// phase maths uses the venue's own calendar day rather than the viewer's.
export function venueToday(timezone = 'America/Cancun') {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function phaseFor(trip, today = venueToday(trip?.timezone)) {
  if (!trip) return 'before';
  if (today < trip.start_date) return 'before';
  if (today > trip.end_date) return 'after';
  return 'during';
}

// ------------------------------------------------------------------ misc
export const id = () => crypto.randomUUID();

export function minutesBetween(aIso, bIso) {
  const a = Date.parse(aIso), b = Date.parse(bIso);
  if (Number.isNaN(a) || Number.isNaN(b)) return Infinity;
  return Math.abs(a - b) / 60000;
}

// Turn HH:MM into minutes from midnight; late-night times before 05:00 are
// treated as belonging to the previous evening so a 00:30 set does not look
// like it clashes with breakfast.
export function slotMinutes(day, time) {
  if (!time) return null;
  const [h, m] = time.split(':').map(Number);
  const base = Date.parse(`${day}T00:00:00Z`) / 60000;
  const shift = h < 5 ? 24 * 60 : 0;
  return base + h * 60 + m + shift;
}

export function sanitizeText(value, max = 2000) {
  if (value === null || value === undefined) return null;
  const s = String(value).replace(/\u0000/g, '').trim();
  if (!s) return null;
  return s.slice(0, max);
}

export const bool = (v) => (v ? 1 : 0);

/* The venue's wall clock as a slot number, on the same scale slotMinutes()
   uses, so "what is on now" is a plain numeric comparison against the
   events rather than a date-arithmetic puzzle.

   The festival day runs past midnight. A 1am set belongs to the night
   before, which is why slotMinutes() pushes anything before 5am into the
   previous day with a +24h shift. The same shift has to be applied here or
   the two scales disagree for four hours every night, which is exactly when
   people are looking at the schedule. */
export function venueSlotNow(timezone = 'America/Cancun') {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone, hour12: false,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date()).reduce((acc, p) => (acc[p.type] = p.value, acc), {});

  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  let day = `${parts.year}-${parts.month}-${parts.day}`;

  // Before 5am the festival day is still yesterday's.
  if (hour < 5) {
    const d = new Date(Date.parse(`${day}T00:00:00Z`) - 86400000);
    day = d.toISOString().slice(0, 10);
  }
  const base = Date.parse(`${day}T00:00:00Z`) / 60000;
  return { day, slot: base + hour * 60 + minute + (hour < 5 ? 24 * 60 : 0) };
}
