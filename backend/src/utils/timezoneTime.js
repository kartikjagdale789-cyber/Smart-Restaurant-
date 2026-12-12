import { AppError } from './AppError.js';

function getTimeZoneOffsetMs(dateUtc, timeZone) {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = dtf.formatToParts(dateUtc);
  const map = {};
  for (const part of parts) {
    if (part.type !== 'literal') map[part.type] = part.value;
  }

  const hour = map.hour === '24' ? '00' : map.hour;
  const asUtc = Date.UTC(
    Number(map.year),
    Number(map.month) - 1,
    Number(map.day),
    Number(hour),
    Number(map.minute),
    Number(map.second)
  );
  return asUtc - dateUtc.getTime();
}

export function isValidTimeZone(timeZone) {
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function getSafeTimeZone(timeZone) {
  if (timeZone && isValidTimeZone(timeZone)) return timeZone;
  return 'Asia/Kolkata';
}

/**
 * Returns YYYY-MM-DD for a Date instant evaluated inside the restaurant's timezone.
 */
export function getDateKeyInTimeZone(date = new Date(), timeZone = 'Asia/Kolkata') {
  const tz = getSafeTimeZone(timeZone);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Parses `dateKey` (YYYY-MM-DD) + `timeStr` (HH:mm) inside `timeZone` into a UTC Date.
 */
export function zonedDateTimeToUtc(dateKey, timeStr, timeZone = 'Asia/Kolkata') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))) {
    throw new AppError('Date must be formatted as YYYY-MM-DD.', 400);
  }
  if (!/^\d{2}:\d{2}$/.test(String(timeStr || ''))) {
    throw new AppError('Time must be formatted as HH:mm.', 400);
  }

  const [y, m, d] = dateKey.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    throw new AppError('Invalid time value.', 400);
  }

  const tz = getSafeTimeZone(timeZone);
  const naiveUtc = new Date(Date.UTC(y, m - 1, d, hh, mm, 0, 0));
  const offset = getTimeZoneOffsetMs(naiveUtc, tz);
  const corrected = new Date(naiveUtc.getTime() - offset);
  // Second pass handles DST boundaries accurately
  const offset2 = getTimeZoneOffsetMs(corrected, tz);
  return new Date(naiveUtc.getTime() - offset2);
}

export function timeStringToMinutes(timeStr) {
  if (!/^\d{2}:\d{2}$/.test(String(timeStr || ''))) {
    throw new AppError('Time must be formatted as HH:mm.', 400);
  }
  const [hh, mm] = timeStr.split(':').map(Number);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) {
    throw new AppError('Invalid HH:mm time value.', 400);
  }
  return hh * 60 + mm;
}
