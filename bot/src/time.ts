const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(tz: string) {
  let f = cache.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    cache.set(tz, f);
  }
  return f;
}

export function validTz(tz: string) {
  try { fmt(tz); return true; } catch { return false; }
}

function parts(at: number, tz: string) {
  const p: Record<string, string> = {};
  for (const x of fmt(tz).formatToParts(at)) p[x.type] = x.value;
  return p;
}

/** Местная дата YYYY-MM-DD и время HH:MM. */
export function local(at: number, tz: string) {
  const p = parts(at, tz);
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** Местные дата и время в момент UTC, с учётом летнего времени. '24:00' это полночь следующего дня. */
export function zoned(date: string, time: string, tz: string): number {
  const [h, m] = time.split(':').map(Number);
  const want = Date.parse(date + 'T00:00:00Z') + (h * 60 + m) * 60_000;
  let at = want;
  for (let i = 0; i < 2; i++) {
    const p = parts(at, tz);
    const seen = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    at += want - seen;
  }
  return at;
}

export function addDays(date: string, n: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}
export function isWeekend(date: string) {
  const d = new Date(date + 'T00:00:00Z').getUTCDay();
  return d === 0 || d === 6;
}
