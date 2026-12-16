const pad = n => String(n).padStart(2, '0');
export const isoDay = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function yearRange(year, today) {
  const now = isoDay(today), end = `${year}-12-31`;
  return { from: `${year}-01-01`, to: now < end ? now : end };
}

export function dayRanges({ from, to }) {
  const [y, m, d] = from.split('-').map(Number), days = [];
  for (let i = 0; ; i++) {
    const day = isoDay(new Date(y, m - 1, d + i));
    if (day > to) return days;
    days.push({ from: day, to: day });
  }
}

export function halves({ from, to }) {
  const days = dayRanges({ from, to }), middle = Math.ceil(days.length / 2);
  return [{ from, to: days[middle - 1].to }, { from: days[middle].from, to }];
}

function localTime(day, clock) {
  const offset = -new Date(`${day}T${clock}`).getTimezoneOffset(), size = Math.abs(offset);
  return `${day}T${clock}${offset < 0 ? '-' : '+'}${pad(Math.floor(size / 60))}:${pad(size % 60)}`;
}
export const startOf = ({ from }) => localTime(from, '00:00:00');
export const endOf = ({ to }) => localTime(to, '23:59:59');
export const period = range => `${startOf(range)}..${endOf(range)}`;
