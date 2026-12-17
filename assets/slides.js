const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const num = n => n.toLocaleString('en-US');
const pl = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const sum = a => a.reduce((x, y) => x + y, 0);
const pct = (a, b) => Math.round(a / b * 100);
const share = (a, b) => { const p = a / b * 100; return a && p < 1 ? 'under 1' : a < b && p > 99 ? 'over 99' : String(Math.round(p)); };
const upper = s => s[0].toUpperCase() + s.slice(1);
const between = (n, low, high) => Math.max(low, Math.min(high, n));
const HALF_YEAR = year => Math.round((Date.UTC(year, 6, 1) - Date.UTC(year, 0, 1)) / 864e5);
const hh = h => String(h).padStart(2, '0') + ':00';
const widest = c => /[MWm@%]/.test(c) ? 1.03 : /[A-Zw]/.test(c) ? .85 : /[ .,:;'!|Iijlft\-()]/.test(c) ? .43 : .66;
const fit = (text, max, width = 84) => Math.min(max, width / sum([...String(text)].map(widest))).toFixed(2);
const dateText = d => `${d.getDate()} ${MONTHS[d.getMonth()]}`;
const times = x => x >= 10 ? Math.round(x) : x.toFixed(1).replace('.0', '');

// One square stands for 1, 2, 5, 10... items, so any total stays readable.
const unitFor = (n, max) => { for (let k = 1; ; k *= 10) for (const m of [1, 2, 5]) if (n / (k * m) <= max) return k * m; };
const unitText = (u, one, many) => u === 1 ? `Each square is one ${one}.` : `Each square is ${num(u)} ${many || one + 's'}.`;

// Everything inside picture() is only for the eye. Screen readers and the spoken text skip it.
const picture = html => `<!--p--><div aria-hidden="true">${html}</div><!--/p-->`;
const spoken = html => html.replace(/<!--p-->.*?<!--\/p-->/gs, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&(amp|lt|gt|quot|nbsp);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' }[name])).replace(/\s+/g, ' ').replace(/ ([.,])/g, '$1').trim();

// One path for each colour keeps 2,000 squares as cheap as one.
function sheet(cells, cols, rows, size) {
  const paths = new Map();
  for (const [x, y, color] of cells) paths.set(color, (paths.get(color) ?? '') + `M${x}.09 ${y}.09h.66v.66h-.66z`);
  return `<svg class="sheet" viewBox="0 0 ${(cols - .16).toFixed(2)} ${(rows - .16).toFixed(2)}" style="${size}">${[...paths].map(([color, path]) => `<path fill="${color}" stroke="${color}" d="${path}"/>`).join('')}</svg>`;
}
const wipe = (way, html, delay = .2, time = .9, steps = 0) => `<div class="wipe ${way}" style="--d:${delay.toFixed(2)}s;--t:${time}s${steps ? `;--e:steps(${steps})` : ''}"><div>${html}</div></div>`;

// Blocks that are compared get the same "most", so their squares have the same size.
function block(n, w, h, color, { maxCell = 12, way = 'up', delay, time, most = n } = {}) {
  if (!n) return '';
  let cols = Math.max(1, Math.ceil(w / maxCell));
  while (Math.ceil(most / cols) * (w / cols) > h) cols++;
  const rows = Math.ceil(n / cols), cells = Array.from({ length: n }, (_, i) => [i % cols, Math.floor(i / cols), color(i)]).filter(c => c[2]);
  return wipe(way, sheet(cells, cols, rows, `width:${w}cqw`), delay, time, way === 'left' || way === 'right' ? cols : rows);
}

const hundred = color => sheet(Array.from({ length: 100 }, (_, i) => [i % 10, Math.floor(i / 10), color(i)]).filter(c => c[2]), 10, 10, 'width:76cqw');

const title = (text, { size = 9.6, how = 'rise', delay = .1, style = '' } = {}) => `<h2 class="${how}" style="font-size:${size}cqw;${style}">${text.split(' ').map((word, i) => `<span style="--d:${(delay + i * .035).toFixed(2)}s">${word}</span>`).join(' ')}</h2>`;
const number = (n, size, how = 'pop', delay = .15) => `<div class="n ${how}" style="font-size:${size}cqw;--d:${delay.toFixed(2)}s"><!--p--><span aria-hidden="true" data-n="${n}">${num(n)}</span><!--/p--><span class="final">${num(n)}</span></div>`;
const note = (text, delay = .7, style = '') => `<p class="c in" style="--d:${delay.toFixed(2)}s;${style}">${text}</p>`;

// Background squares stay inside this box, between the title and the picture, so they are never behind text.
// Each one: left %, top %, size in % of the height, colour, turn, seconds, drift x, drift y.
const DRIFTS = {
  right: [[70, 10, 76, 0, 9, 13, -9, 5], [52, 12, 24, 1, -14, 9, 8, 10], [42, 62, 14, 2, 20, 7, -12, -14]],
  left: [[-15, 14, 72, 0, -10, 14, 8, 5], [30, 58, 26, 1, 16, 9, 10, -12], [88, 20, 34, 2, -8, 11, -9, 14]],
  narrow: [[-24, 10, 66, 0, -11, 14, 8, 5], [36, 46, 30, 1, 16, 9, 10, -12], [14, 78, 14, 2, -8, 8, 12, -14]],
  steps: [[4, 70, 18, 1, 6, 8, 5, -16], [21, 50, 30, 0, -6, 10, 4, -12], [45, 30, 44, 2, 8, 12, -5, 9], [76, 6, 70, 0, -7, 14, -7, 8]],
  loose: [[-5, 42, 46, 0, 12, 12, 9, -12], [26, 10, 18, 1, -20, 8, 12, 14], [47, 60, 22, 2, 10, 9, -10, -18], [66, 16, 34, 0, -12, 11, 8, 12], [91, 48, 44, 1, 14, 13, -12, -12]],
  still: [[-9, 22, 62, 0, 0, 0, 0, 0], [20, 60, 24, 1, 0, 0, 0, 0], [84, 8, 78, 2, 0, 0, 0, 0]],
};
const air = (kind, colors, style = '') => `<!--p--><div class="space" style="${style}" aria-hidden="true">${kind ? DRIFTS[kind].map(([x, y, size, color, turn, time, dx, dy]) =>
  `<i${time ? ' class="f"' : ''} style="left:${x}%;top:${y}%;width:min(${size}cqh,${(size * .6).toFixed(1)}cqw);background:${colors[color]};--r:${turn}deg;--t:${time}s;--x:${dx}%;--y:${dy}%"></i>`).join('') : ''}</div><!--/p-->`;
const key = (color, text, delay) => `<div class="key in" style="--d:${delay}s">${picture(`<i style="background:${color}"></i>`)}<p>${text}</p></div>`;
const burst = (n, colors, style, look = '') => `<div class="burst ${look}" style="${style}">${Array.from({ length: n }, (_, i) => {
  const angle = i / n * 2 * Math.PI + i % 3 * .2, far = 34 + i * 7 % 5 * 9;
  return `<i style="width:${(3 + i * 5 % 4 * 1.9).toFixed(1)}cqw;background:${colors[i % colors.length]};--x:${(Math.cos(angle) * far).toFixed(1)}cqw;--y:${(Math.sin(angle) * far * 1.3).toFixed(1)}cqw;--r:${i * 67 % 180 - 90}deg"></i>`;
}).join('')}</div>`;

const GLYPH = {
  eye: ['000000000','001111100','010000010','100111001','101111101','100111001','010000010','001111100','000000000'],
  up: ['000010000','000111000','001111100','011111110','111111111','000111000','000111000','000111000','000111000'],
  moon: ['001111000','011100000','111000000','111000000','111000000','111000001','011100011','001111110','000111100'],
  plus: ['000111000','000111000','000111000','111111111','111111111','111111111','000111000','000111000','000111000'],
  brick: ['111101111','111101111','000000000','110111011','110111011','000000000','111101111','111101111','000000000'],
  flame: ['000010000','000110000','000111000','001111010','011111110','111101111','111000111','011000110','001111100'],
  heart: ['011000110','111101111','111111111','111111111','011111110','001111100','000111000','000010000','000000000'],
  seed: ['011000110','111101111','111111111','011111110','000010000','000010000','000010000','001111100','011111110'],
};
const glyph = (g, on, off, how) => {
  const at = n => (n / 8.84 * 100).toFixed(2), delay = (x, y) => (.75 + (8 - y) * .13 + Math.abs(x - 4) * .05).toFixed(2);
  const lit = GLYPH[g].flatMap((row, y) => [...row].flatMap((v, x) => v === '1' ? [`<i style="left:${at(x)}%;top:${at(y)}%;background:${on};--d:${delay(x, y)}s"></i>`] : []));
  return `<div class="glyph ${how}">${sheet(Array.from({ length: 81 }, (_, i) => [i % 9, Math.floor(i / 9), off]), 9, 9, 'width:100%')}${lit.join('')}</div>`;
};

function persona(d) {
  const did = d.publicOnly ? `You ${d.lead.verb} ${pl(d.lead.n, d.lead.unit)} in ${d.year}.` : `You contributed on ${pl(d.active, 'day')} in ${d.year}.`;
  const c = d.commits || 1, has = part => !d.missing?.includes(part);
  const fits = [
    { name: 'The Reviewer', g: 'eye', s: d.reviews.n / Math.max(60, d.prs.opened), why: `You reviewed ${pl(d.reviews.n, 'pull request')} and opened ${num(d.prs.opened)}.`, card: 'Reviews more than they open.', ok: has('pull requests') && d.reviews.n >= 20 && d.reviews.n > d.prs.opened },
    { name: 'The Fixer', g: 'plus', s: Math.min(2.4, d.types.fix / Math.max(1, d.types.feat)), why: `You made ${pl(d.types.fix, 'fix', 'fixes')} and ${pl(d.types.feat, 'feature')}.`, card: 'Fixes more than they add.', ok: d.labelsUsed && d.types.fix >= 20 && d.types.fix > d.types.feat },
    { name: 'The Night Owl', g: 'moon', s: d.night / c * 2.4, why: `You made ${pct(d.night, c)}% of your commits between 21:00 and 05:00.`, card: 'Commits after dark.', ok: d.hoursUsed && d.night / c > .4 },
    { name: 'The Shipper', g: 'up', s: d.prs.merged / 320, why: `${num(d.prs.merged)} of your ${num(d.prs.opened)} pull requests were merged.`, card: 'Gets a lot of work merged.', ok: d.prs.merged >= 50 },
    { name: 'The Steady One', g: 'flame', s: d.streak / 60, why: `You contributed ${pl(d.streak, 'day')} in a row.`, card: 'Contributes day after day.', ok: !d.publicOnly && d.streak >= 14 },
    { name: 'The Builder', g: 'brick', s: .5, why: `You made ${pl(d.types.feat, 'feature')} in ${d.year}.`, card: 'Builds new things.', ok: d.labelsUsed && d.types.feat >= 20 },
  ].filter(x => x.ok).sort((a, b) => b.s - a.s);
  if (!fits.length && !(has('commits') && has('pull requests'))) return { name: 'The Contributor', g: 'heart', why: did, card: 'Takes part, day by day.' };
  return fits[0] || { name: 'The Starter', g: 'seed', why: `${did} Every project starts with a first commit.`, card: 'Growing something new.' };
}

function overview(days, at) {
  const months = MONTHS.map((_, m) => sum(days.filter((_, i) => at(i).getMonth() === m)));
  const max = Math.max(...days), sorted = days.filter(Boolean).sort((a, b) => a - b);
  const cut = [.25, .5, .75].map(f => sorted[Math.floor(f * sorted.length)] || 1);
  return { days, months, max, topMonth: months.indexOf(Math.max(...months)), active: sorted.length, level: n => !n ? 0 : 1 + cut.filter(c => n > c).length };
}

function derive(p) {
  const at = i => new Date(p.year, 0, 1 + i), calendar = overview(p.days, at), { months, max } = calendar;
  const d = {
    ...p, ...calendar, at, total: sum(p.days), streak: p.streak.days, streakFrom: p.streak.from, streakTo: p.streak.to,
    maxDay: p.days.indexOf(max), peak: p.hours.indexOf(Math.max(...p.hours)), night: sum(p.hours.filter((_, h) => h >= 21 || h < 5)),
    h1: sum(months.slice(0, 6)), h2: sum(months.slice(6)),
    hoursUsed: p.commits >= 20, labelsUsed: p.types.labelled >= p.commits * .25,
  };
  if (d.publicOnly) {
    d.byCommit = overview(p.commitDays, at);
    d.lead = [{ n: p.commits, unit: 'commit', verb: 'made' }, { n: p.prs.opened, unit: 'pull request', verb: 'opened' }, { n: p.reviews.n, unit: 'pull request', verb: 'reviewed' }].find(x => x.n);
    d.lead.name = `${d.lead.unit}${d.lead.n === 1 ? '' : 's'}${d.commits ? '' : ` ${d.lead.verb}`}`;
  }
  d.persona = persona(d);
  return d;
}

const DIGIT = ['01110 10001 10001 10001 10001 10001 01110','00100 01100 00100 00100 00100 00100 01110','01110 10001 00001 00110 01000 10000 11111','11110 00001 00001 01110 00001 00001 11110','00010 00110 01010 10010 11111 00010 00010','11111 10000 11110 00001 00001 10001 01110','01110 10000 10000 11110 10001 10001 01110','11111 00001 00010 00100 01000 01000 01000','01110 10001 10001 01110 10001 10001 01110','01110 10001 10001 01111 00001 00001 01110'].map(s => s.split(' '));
const LV = ['#151b23', '#033a16', '#196c2e', '#2ea043', '#56d364'];
const lum = hex => { const v = [1, 3, 5].map(i => parseInt(hex.substr(i, 2), 16) / 255).map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
const contrast = (a, b) => { const [low, high] = [lum(a), lum(b)].sort((x, y) => x - y); return (high + .05) / (low + .05); };
const ink = hex => contrast(hex, '#000000') >= contrast(hex, '#ffffff') ? '#000000' : '#ffffff';

const calendarFacts = d => [
  [num(d.total), d.total === 1 ? 'contribution' : 'contributions'], [pl(d.streak, 'day'), 'longest streak'],
  d.prs.merged >= 3 && [num(d.prs.merged), 'pull requests merged'], d.reviews.n >= 3 && [num(d.reviews.n), 'pull requests reviewed'],
  [MONTHS[d.topMonth], 'busiest month'], d.langs[0] && [d.langs[0].n, 'top language'],
  [num(d.active), d.active === 1 ? 'active day' : 'active days'], d.hoursUsed && [hh(d.peak), 'usual commit hour'],
];
const workFacts = d => [
  [num(d.lead.n), d.lead.name], d.prs.merged >= 3 ? [num(d.prs.merged), 'pull requests merged'] : d.commits && d.prs.opened >= 3 && [num(d.prs.opened), 'pull requests opened'],
  (d.commits || d.prs.opened) && d.reviews.n >= 3 && [num(d.reviews.n), 'pull requests reviewed'], d.langs[0] && [d.langs[0].n, 'top language'],
  d.commits && [num(d.repoCount), d.repoCount === 1 ? 'repository' : 'repositories'], d.hoursUsed && [hh(d.peak), 'usual commit hour'],
  d.reviews.n >= 3 && [num(d.reviews.people.length), d.reviews.people.length === 1 ? 'person you reviewed' : 'people you reviewed'],
];
const facts = (d, skip = 0) => (d.publicOnly ? workFacts : calendarFacts)(d).filter(Boolean).slice(skip, skip + 6);

const streakDays = d => `<div class="cells">${[...'SMTWTFS'].map(x => `<span>${x}</span>`).join('')}${'<b></b>'.repeat(d.at(d.streakFrom).getDay())}${d.days.slice(d.streakFrom, d.streakTo + 1).map((n, i) => `<i class="pop" style="--d:${(.3 + i * .025).toFixed(3)}s;font-size:${fit(d.max, 4.2, 9.4)}cqw">${n}</i>`).join('')}</div>`;
const STREAK_SHADE = ['#4bd06f', '#2f9a55', '#1f7443', '#134d30', '#0a241b'];
const dayOfYear = (year, month) => Math.round((Date.UTC(year, month, 1) - Date.UTC(year, 0, 1)) / 864e5);
function streakMonths(d) {
  const first = d.at(d.streakFrom).getMonth(), count = d.at(d.streakTo).getMonth() - first + 1;
  const month = m => {
    const start = new Date(d.year, m, 1).getDay(), size = new Date(d.year, m + 1, 0).getDate(), from = dayOfYear(d.year, m);
    const cells = Array.from({ length: size }, (_, i) => {
      const day = from + i, inside = day >= d.streakFrom && day <= d.streakTo, at = start + i;
      return [at % 7, Math.floor(at / 7), STREAK_SHADE[inside ? d.level(d.days[day]) : 0]];
    });
    return `<div class="pop" style="--d:${(.3 + (m - first) * .07).toFixed(2)}s"><b>${MONTHS[m].slice(0, 3)}</b>${sheet(cells, 7, 6, 'width:100%')}</div>`;
  };
  return `<div class="year" style="grid-template-columns:repeat(${count > 9 ? 4 : 3},1fr)">${Array.from({ length: count }, (_, i) => month(first + i)).join('')}</div>`;
}

function yearStrip(d, { days, level, topMonth } = d) {
  const off = d.at(0).getDay(), rows = 54;
  const cells = days.map((n, i) => [(i + off) % 7, Math.floor((i + off) / 7), LV[level(n)]]);
  const month = (name, m) => `<span class="in${m === topMonth ? ' top' : ''}" style="top:${(Math.ceil((dayOfYear(d.year, m) + off) / 7) / rows * 100).toFixed(2)}%;--d:${(.2 + m * .1).toFixed(1)}s">${name.slice(0, 3)}</span>`;
  return picture(`<div class="strip">${MONTHS.map(month).join('')}${wipe('down', sheet(cells, 7, rows, 'height:100%'), .2, 1.3)}</div>`);
}

const REVEAL = 2.4;
const cardLayouts = d => [d.publicOnly ? d.commits ? 'Clock' : 'Facts' : 'Calendar', 'Headline', 'Personality'];
const icon = path => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
const PLAY = 'M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z';
const MARK = { yes: 'M4 12.5l5.5 5.5L20 7', no: 'M6 6l12 12M18 6L6 18' };

const aiTitle = part => part === 1 ? 'AI co-authored all your commits.' : part >= .75 ? 'AI co-authored most of your commits.' : part >= .2 ? 'You and AI wrote code together.'
  : `AI helped with ${part >= .05 ? 'some' : 'a small part'} of your commits.`;

// calendar marks the slides that need a calendar with all the work. when() returns '' to show the slide, or the reason for leaving it out. via is how the slide arrives. energy is how full the music is.
const SLIDES = [
  { id: 'Cover', label: '', bg: '#0d1117', fg: '#f0f6fc', via: 'grow', energy: 1, stop: 'start', html(d) {
    const lit = [...String(d.year)].flatMap((c, k) => DIGIT[c].flatMap((row, y) => [...row].flatMap((v, x) => v === '1' ? [[(k % 2 ? 7 : 1) + x, y + (k > 1 ? 8 : 0)]] : [])));
    const cell = (x, y, look, style) => `<i class="${look}" style="grid-area:${y + 1}/${x + 1};${style}"></i>`;
    const stars = Array.from({ length: 22 }, (_, i) => [i * 5 % 13, i * 7 % 16]).filter(([x, y]) => !lit.some(l => l[0] === x && l[1] === y));
    return `${picture(`<div class="sky">${sheet(Array.from({ length: 13 * 24 }, (_, i) => [i % 13, Math.floor(i / 13), LV[0]]), 13, 24, 'width:100%')}<div class="lights">
      ${stars.map(([x, y], i) => cell(x, y, 'f star', `--t:${3 + i % 4}s;--d:${(-i * .7).toFixed(1)}s`)).join('')}${lit.map(([x, y], i) => cell(x, y, `light l${[3, 4, 4, 3, 4][i * 7 % 5]}`, `--d:${(.15 + x * .05 + y * .035).toFixed(2)}s`)).join('')}</div></div>`)}
    <div class="foot">${title(esc(d.login), { size: Math.max(4.6, fit(d.login, 8.4)), delay: .4 })}${title('Your year on GitHub.', { size: 8.4, delay: .5, style: 'margin-top:1cqw' })}
    <button type="button" class="start in" style="--d:.7s">${icon(PLAY)}Start</button>${note('Best with sound on.', .8, 'margin-top:3cqw;color:#9da7b3')}</div>`;
  } },

  { id: 'Total contributions', calendar: true, bg: '#0d1117', fg: '#f0f6fc', via: 'grow', energy: 2, html(d) {
    return `<div class="beside"><div>${number(d.total, fit(num(d.total), 22, 50))}${title(`${d.total === 1 ? 'contribution' : 'contributions'} in ${d.year}`, { size: 6.8, delay: .25, style: 'margin-top:1cqw' })}</div>${air('narrow', ['#196c2e', '#56d364', '#2ea043'], 'margin-right:0')}
    <div>${title(`${MONTHS[d.topMonth]} was your busiest month, with ${num(d.months[d.topMonth])}.`, { size: 5.4, delay: .6, style: 'line-height:1.2' })}${note(`You contributed on ${pl(d.active, 'day')}.`, 1, 'margin-top:3cqw;color:#9da7b3')}</div></div>${yearStrip(d)}`;
  } },

  { id: 'Your year', bg: '#0d1117', fg: '#f0f6fc', via: 'grow', energy: 2, when: d => !d.publicOnly ? 'The calendar has all the work.' : '', html(d) {
    const { months, topMonth, active } = d.byCommit, level = n => n && active < 40 ? 4 : d.byCommit.level(n);
    return `<div class="${d.commits ? 'beside' : 'whole'}"><div>${number(d.lead.n, fit(num(d.lead.n), 22, 50))}${title(`${d.lead.name} in ${d.year}`, { size: 6.8, delay: .25, style: 'margin-top:1cqw' })}</div>${air('narrow', ['#196c2e', '#56d364', '#2ea043'], 'margin-right:0')}
    <div>${d.commits ? `${title(`${MONTHS[topMonth]} was your busiest month, with ${num(months[topMonth])}.`, { size: 5.4, delay: .6, style: 'line-height:1.2' })}${note(`You committed on ${pl(active, 'day')}.`, .9, 'margin-top:3cqw')}` : ''}
    ${note('To see your calendar and longest streak here too, turn on private contributions in your GitHub profile settings, then run the command again.', 1.1, 'margin-top:3cqw;color:#9da7b3')}</div></div>${d.commits ? yearStrip(d, { ...d.byCommit, level }) : ''}`;
  } },

  { id: 'Compared with last year', calendar: true, label: 'Last year', bg: '#8dd6ff', fg: '#101411', via: 'up', energy: 3, when: d => !d.last || d.last.total < 10 ? 'There is not enough activity last year to compare.' : '', html(d) {
    const u = unitFor(Math.max(d.total, d.last.total), 200), r = d.total / d.last.total;
    const col = (n, y, c, delay) => `<div class="col">${picture(block(Math.max(1, Math.round(n / u)), 40, 74, () => c, { maxCell: 4, delay, time: .7, most: Math.round(Math.max(d.total, d.last.total) / u) }))}${number(n, fit(num(n), 10, 40), 'pop', delay + .3)}${note(y, delay + .4)}</div>`;
    return `${title(r >= 1.5 ? `${times(r)} times last year's total.` : r >= 1.02 ? `${pct(d.total - d.last.total, d.last.total)}% more than last year.` : r > .98 ? 'About the same as last year.' : d.complete ? 'A quieter year than the last one.' : `${d.year} so far, next to all of ${d.year - 1}.`)}${air('right', ['#ffffff', '#0040a7', '#101411'])}
    <div class="two">${col(d.last.total, `contributions<br>in ${d.year - 1}`, '#0040a7', .2)}${col(d.total, `contributions<br>in ${d.year}${d.complete ? '' : ' so far'}`, '#101411', .55)}</div>
    ${note(`Longest streak: ${pl(d.last.streak, 'day')} in ${d.year - 1}, ${pl(d.streak, 'day')} in ${d.year}.`, 1.1, 'margin-top:4cqw')}`;
  } },

  { id: 'Two halves', calendar: true, bg: '#5b21c9', fg: '#ffffff', via: 'grow', energy: 3, when: d => d.total < 50 ? 'There are fewer than 50 contributions.' : d.days.length <= HALF_YEAR(d.year) ? 'The second half of the year has not started.' : '', html(d) {
    const big = Math.max(d.h1, d.h2), small = Math.min(d.h1, d.h2), more = d.h2 >= d.h1, side = Math.max(3, 84 * Math.sqrt(small / big));
    const even = small && big / small < 1.15, early = 'January to June', late = `July to December${d.complete ? '' : ' so far'}`;
    const words = !d.h1 ? 'Your year started after June.' : more && !even ? 'You sped up after June.' : !d.complete ? 'Your year so far, in two halves.' : even ? 'You kept a similar pace all year.' : 'You started the year fast.';
    const half = ([n, text], i) => `<div>${picture(`<div class="half-box"><div class="unfold" style="--d:${.2 + i * .25}s;width:${(40 * Math.sqrt(n / big)).toFixed(1)}cqw;background:${i ? '#5fed83' : '#dbbffd'}"></div></div>`)}<div style="margin-top:3cqw">${number(n, fit(num(n), 10, 40), 'pop', .4 + i * .25)}</div>${note(text, .6 + i * .25)}</div>`;
    return `${title(words, { how: 'from-left' })}${air('loose', ['#7a45e0', '#5fed83', '#dbbffd'])}
    ${side > 58 ? `<div class="two">${[[d.h1, early], [d.h2, late]].map(half).join('')}</div>`
    : `<div class="half unfold" style="--d:.2s"><div>${number(big, fit(num(big), 13, 50), 'pop', .5)}${note(more ? late : early, .6)}</div>${small ? `<i class="unfold" style="--d:.75s;width:${side.toFixed(1)}cqw;height:${side.toFixed(1)}cqw"></i>` : ''}</div>
    ${note(small ? `The dark square is ${more ? early : late}: <b>${num(small)}</b>.` : `There were no contributions from ${more ? early : late}.`, 1, 'font-size:4.8cqw;margin-top:4cqw')}`}`;
  } },

  { id: 'Private and public', calendar: true, bg: '#0d1117', fg: '#f0f6fc', via: 'fade', energy: 1, when: d => !d.priv || d.priv === d.total ? 'All contributions have the same visibility.' : '', html(d) {
    const p = between(pct(d.priv, d.total), 1, 99), closed = '#56d364', open = '#8dd6ff';
    return `${title(`${upper(share(d.priv, d.total))}% of your work was private.`)}${air()}
    ${picture(`<div class="over">${wipe('down', hundred(i => i < p && closed), .3, .9, 10)}<div>${wipe('up', hundred(i => i >= p && open), .9, .6, 10)}</div></div>`)}
    ${key(closed, pl(d.priv, 'private contribution'), .6)}${key(open, pl(d.total - d.priv, 'public contribution'), 1)}
    ${note('Contributions are commits, pull requests, reviews and issues. Each square is about 1%.', 1.3, 'margin-top:4cqw;color:#9da7b3')}`;
  } },

  { id: 'Biggest day', calendar: true, bg: '#ff80d2', fg: '#101411', via: 'up', energy: 4, when: d => d.max < 5 ? 'No day has 5 or more contributions.' : '', html(d) {
    const u = unitFor(d.max, 400);
    return `${title(`${dateText(d.at(d.maxDay))} was your biggest day.`)}${air('steps', ['#ffffff', '#101411', '#ffc4ea'])}${picture(block(Math.round(d.max / u), 84, 76, () => '#101411', { maxCell: 14, delay: .2, time: 1.2 }))}
    <div class="aside" style="margin-top:5cqw">${number(d.max, fit(num(d.max), 22, 44), 'slam', .3)}${note(`contributions in one day. Your average active day has ${num(Math.round(d.total / d.active))}.${u > 1 ? ` ${unitText(u, 'contribution')}` : ''}`, .9)}</div>`;
  } },

  { id: 'Longest streak', calendar: true, bg: '#5fed83', fg: '#0a241b', via: 'side', energy: 4, when: d => d.streak < 3 ? 'The longest streak is under 3 days.' : '', html(d) {
    const few = d.streak <= 42;
    return `${number(d.streak, 30, 'slam')}${title('days in a row', { delay: .3, style: 'margin-top:1cqw' })}${air('right', ['#bfffd1', '#0a241b', '#ffffff'])}
    ${picture(few ? streakDays(d) : streakMonths(d))}
    ${note(`${dateText(d.at(d.streakFrom))} to ${dateText(d.at(d.streakTo))}. ${few ? "Each number is that day's contributions." : 'Darker squares are busier days.'}`, 1.1, 'margin-top:4cqw')}`;
  } },

  { id: 'Question', bg: '#f2f5f3', fg: '#101411', via: 'up', energy: 2, stop: 'answer', when: d => !d.hoursUsed ? 'There are fewer than 20 commits.' : '', html(d, pick = null) {
    const hours = [0, 6, 11, 17].map(x => (d.peak + x) % 24).sort((a, b) => a - b), done = pick !== null, right = pick === d.peak;
    const option = (h, i) => {
      const [look, mark] = !done ? ['enter', ''] : h === d.peak ? ['yes', icon(MARK.yes) + (right ? 'Your answer' : 'Correct')] : h === pick ? ['no', `${icon(MARK.no)}Your answer`] : ['no', ''];
      return `<button type="button" class="opt ${look}" style="--d:${(.12 + i * .07).toFixed(2)}s" data-hour="${h}"${done ? ' disabled' : ''}>${hh(h)}${mark && ` <span class="mark">${mark}</span>`}</button>`;
    };
    const answer = right ? `Yes. ${hh(d.peak)} is your hour.` : `Not this time. It is ${hh(d.peak)}.`;
    return `${title('When do you commit most?')}${done ? `<p class="answer react">${answer}</p>` : note('Choose an hour.', .3, 'font-size:5.4cqw;margin-top:3cqw')}${air('loose', ['#5fed83', '#ff80d2', '#8dd6ff'])}
    <div class="opts">${hours.map(option).join('')}</div>${done && right ? picture(burst(14, ['#08872b', '#ff80d2', '#5b21c9', '#da7210'], 'top:60%', 'react')) : ''}<button type="button" class="skip in" style="--d:.7s"${done ? ' disabled' : ''}>Skip this question</button>`;
  } },

  { id: 'Commit clock', bg: '#002f7a', fg: '#ffffff', via: 'fade', energy: 3, when: d => !d.hoursUsed ? 'There are fewer than 20 commits.' : '', html(d) {
    const u = unitFor(d.hours[d.peak], 20), squares = n => n ? Math.max(1, Math.round(n / u)) : 0;
    const row = (n, h) => {
      const color = h === d.peak ? '#5fed83' : '#8dd6ff', count = squares(n);
      return `<div class="hour" style="color:${color}"><span>${hh(h)}</span>${n ? `<div class="grow-x" style="--d:${(.2 + h * .025).toFixed(3)}s">${sheet(Array.from({ length: count }, (_, x) => [x, 0, color]), count, 1, `width:${(count * 3.65 - .6).toFixed(2)}cqw`)}</div>` : ''}</div>`;
    };
    return `${title(`${hh(d.peak)} is your hour.`)}${note(unitText(u, 'commit'), .5, 'color:#8dd6ff;margin-top:2cqw')}${air('still', ['#0a3f94', '#5fed83', '#0a3f94'])}${picture(`<div class="hours">${d.hours.map(row).join('')}</div>`)}`;
  } },

  { id: 'Top repositories', bg: '#0d1117', fg: '#f0f6fc', via: 'side', energy: 3, when: d => d.repoCount < 2 ? 'There is only one repository.' : '', html(d) {
    const top = d.repos, u = unitFor(top[0].c, 60), name = r => r.n.split('/').pop();
    const row = (r, i) => `<div><div class="repo from-left"><span class="cut" style="--d:${(.2 + i * .1).toFixed(1)}s">${esc(name(r))}</span> <span style="--d:${(.2 + i * .1).toFixed(1)}s">${num(r.c)}</span></div>${picture(block(Math.max(1, Math.round(r.c / u)), 84, 9, () => LV[i ? 3 : 4], { maxCell: 2.8, way: 'left', delay: .3 + i * .1, time: .7 }))}</div>`;
    return `${title(`You committed to ${num(d.repoCount)} repositories.`)}${air('left', ['#2ea043', '#56d364', '#196c2e'])}<div class="repos">${top.map(row).join('')}</div>${note('Your commits in each repository.', 1.1, 'margin-top:5cqw;color:#9da7b3')}`;
  } },

  { id: 'Languages', bg: '#0d1117', bare: true, via: 'up', energy: 4, fg: d => ink(d.langs[0].color), when: d => !d.langs.length ? 'No repository has a main language.' : '', html(d) {
    const t = d.commits, top = d.langs[0], rest = d.langs.slice(1, 5), [near, far] = ink(top.color) === '#000000' ? ['#ffffff', '#000000'] : ['#000000', '#ffffff'];
    const words = top.c < t ? `${upper(share(top.c, t))}% of your commits were in mainly ${esc(top.n)} repositories.` : `All your commits were in mainly ${esc(top.n)} repositories.`;
    return `<div class="band lead" style="background:${top.color};color:${ink(top.color)}">${title('Your top language was', { size: 7 })}${air('right', [`${near}55`, `${far}cc`, `${near}99`])}<div><div class="n slam" style="font-size:${fit(top.n, 22)}cqw;--d:.25s">${esc(top.n)}</div>${note(words, .7, 'font-size:4.6cqw;margin-top:3cqw')}</div></div>
    ${rest.map((l, i) => `<div class="band slide-up" style="--d:${(.15 + i * .09).toFixed(2)}s;border-color:${ink(l.color)}99;height:${(10.5 + 44 * l.c / t).toFixed(1)}cqw;background-color:${l.color};color:${ink(l.color)}"><span class="cut">${esc(l.n)}</span> <span>${share(l.c, t)}%</span></div>`).join('')}`;
  } },

  { id: 'Features and fixes', bg: '#f2f5f3', fg: '#101411', via: 'side', energy: 4, when: d => !d.labelsUsed || d.types.feat + d.types.fix < 20 ? 'Few commit messages use labels such as "feat" and "fix".' : '', html(d) {
    const { feat, fix } = d.types, all = feat + fix, big = Math.max(feat, fix), u = unitFor(all, 600);
    const part = (n, label, c, way, delay) => `<div>${picture(block(n && Math.max(1, Math.round(n / u)), 84, 72 * big / all, () => c, { maxCell: 5, way, delay, time: .8, most: Math.round(big / u) }))}<p class="${way === 'left' ? 'from-left' : 'from-side'}" style="font-weight:700;font-size:6cqw;margin-top:2cqw"><span style="--d:${delay + .2}s">${num(n)} ${label}</span></p></div>`;
    return `${title(feat === fix ? 'You built and fixed in equal numbers.' : feat > fix ? 'You built more than you fixed.' : 'You fixed more than you built.')}${air('steps', ['#5fed83', '#da7210', '#08872b'])}<div class="parts">${part(feat, feat === 1 ? 'feature' : 'features', '#08872b', 'left', .2)}${part(fix, fix === 1 ? 'fix' : 'fixes', '#da7210', 'right', .45)}</div>${note(d.types.mixed ? 'Based on commit labels such as "feat" and "fix".' : 'Based on "feat" and "fix" commit labels.', 1.1, 'margin-top:4cqw')}`;
  } },

  { id: 'Work with AI', bg: '#dbbffd', fg: '#101411', via: 'grow', energy: 3, when: d => !d.ai || d.ai.n < 5 ? 'Fewer than 5 commits name an AI co-author.' : '', html(d) {
    const p = d.ai.n === d.commits ? 100 : between(pct(d.ai.n, d.commits), 1, 99), part = share(d.ai.n, d.commits);
    return `${title(aiTitle(d.ai.n / d.commits))}${air('left', ['#5b21c9', '#ffffff', '#c3a0ee'])}
    ${picture(`<div class="over pop" style="--d:.15s">${hundred(() => '#c3a0ee')}<div>${wipe('down', hundred(i => i < p && '#5b21c9'), .4, 1, 10)}</div></div>`)}
    ${note(d.ai.n === d.commits ? 'Every commit names an AI co-author.' : `${upper(part)} of every 100 commits ${part === '1' ? 'names' : 'name'} an AI co-author.`, .5, 'font-weight:700;font-size:6cqw;line-height:1.15;margin-top:5cqw')}${note(`${d.ai.tools.slice(0, 3).map(([n, c]) => `${esc(n)}: ${num(c)}`).join('. ')}.`, 1, 'margin-top:2cqw')}`;
  } },

  { id: 'Pull requests', bg: '#0a241b', fg: '#bfffd1', via: 'up', energy: 5, when: d => d.prs.opened < 3 ? 'There are fewer than 3 pull requests.' : '', html(d) {
    const { opened, merged, open, best } = d.prs, u = unitFor(opened, 500), all = Math.round(opened / u), m = merged === opened ? all : between(Math.round(merged / u), 1, all - 1);
    const notes = [merged && merged < opened && 'Bright squares are merged.', !merged && open && `${open === opened ? 'All' : num(open)} of them ${open === 1 ? 'is' : 'are'} still open.`, best && best.n > 2 && `Most in one day: ${best.n}, on ${dateText(new Date(best.date + 'T00:00'))}.`].filter(Boolean).join(' ');
    const end = notes && note(notes, 1.1, 'margin-top:4cqw');
    if (!merged) return `${number(opened, fit(num(opened), 30), 'slam')}${title('pull requests opened.', { size: 7.6, delay: .3 })}${air('steps', ['#08572b', '#5fed83', '#1a7a45'])}
    ${picture(block(all, 84, 62, () => '#5fed83', { maxCell: 8, way: 'down', delay: .3, time: 1 }))}${end}`;
    return `${number(merged, fit(num(merged), 30), 'slam')}${title(`of your ${num(opened)} pull requests ${merged === 1 ? 'was' : 'were'} merged.`, { size: 7.6, delay: .3 })}${air('steps', ['#08572b', '#5fed83', '#1a7a45'])}
    ${picture(`<div class="over">${block(all, 84, 62, () => '#08572b', { maxCell: 8, way: 'left', delay: .15, time: .6 })}<div>${block(all, 84, 62, i => i < m && '#5fed83', { maxCell: 8, way: 'down', delay: .6, time: 1 })}</div></div>`)}${end}`;
  } },

  { id: 'Reviews', bg: '#da7210', fg: '#000000', via: 'side', energy: 4, when: d => d.reviews.n < 3 ? 'There are fewer than 3 reviews.' : '', html(d) {
    const { n, people } = d.reviews, all = Math.round(n / unitFor(n, 500)), others = people.length - 1;
    const top = others && people[0] > people[1] ? between(Math.round(people[0] / n * all), 1, all - 1) : 0;
    return `${title(`You reviewed work from ${others ? `${num(people.length)} people` : 'one person'}.`, { how: 'from-side' })}${air('loose', ['#ffffff', '#000000', '#f0964a'])}${picture(block(all, 84, 56, i => i < top ? '#ffffff' : '#000000', { maxCell: 10, way: 'right', time: 1.1 }))}
    <div style="margin-top:4cqw">${number(n, fit(num(n), 18), 'pop', .4)}${note('pull requests reviewed', .7, 'font-weight:700;font-size:5cqw')}</div>
    ${top ? key('#ffffff', `${num(people[0])} for one person`, .9) + key('#000000', `${num(n - people[0])} for ${others === 1 ? 'the other person' : `the other ${num(others)} people`}`, 1.1) : ''}`;
  } },

  { id: 'Closest teammate', bg: '#ffaba8', fg: '#101411', via: 'fade', energy: 2, when: d => !d.mate || Math.min(d.mate.you, d.mate.them) < 3 ? 'Nobody exchanged 3 or more reviews with this account.' : '', html(d) {
    const { you, them } = d.mate, u = unitFor(Math.max(you, them), 250), name = d.mate.login ? '@' + d.mate.login : 'a teammate';
    const side = (n, label, c, delay) => `<div class="col">${picture(block(Math.max(1, Math.round(n / u)), 40, 74, () => c, { maxCell: 4, delay, time: .8, most: Math.round(Math.max(you, them) / u) }))}${number(n, fit(num(n), 13, 40), 'pop', delay + .3)}${note(label, delay + .4)}</div>`;
    return `${title('You and', { size: 7, how: 'from-left' })}${title(esc(name), { size: Math.max(6, fit(name, 13)), how: 'from-side', delay: .2 })}${air('still', ['#ff8d88', '#b3131b', '#ff8d88'])}<div class="two">${side(you, 'you reviewed<br>for them', '#101411', .25)}${side(them, 'they reviewed<br>for you', '#b3131b', .45)}</div>${note('These are pull requests you reviewed for each other.', 1.1, 'margin-top:4cqw')}`;
  } },

  { id: 'Personality', label: '', bg: '#0a241b', fg: '#bfffd1', later: '#0a241b', via: 'fade', energy: 5, html(d) {
    const { name, g, why } = d.persona, size = fit(name, 15);
    const label = how => `<p class="${how}" style="font-weight:650;font-size:6.4cqw"><span style="--d:.15s">Your GitHub personality</span></p>`;
    return `<!--p--><div class="before" aria-hidden="true">${label('rise')}<h2 style="font-size:${size}cqw">&nbsp;</h2><div class="space"></div>${glyph(g, '#5fed83', '#0f3427', 'draw')}<p class="why">${why}</p></div><div class="flood" aria-hidden="true"></div><!--/p-->
    <div class="after">${label('')}<h2 class="slam" style="font-size:${size}cqw;--d:${REVEAL}s">${name}</h2>${air('loose', ['#bfffd1', '#ffffff', '#2fbf5c'])}${picture(glyph(g, '#0a241b', '#4fd873', ''))}<p class="why in" style="--d:${REVEAL + .35}s">${why}</p></div>
    ${picture(burst(18, ['#ffffff', '#ff80d2', '#5b21c9', '#8dd6ff', '#da7210'], `top:56%;--d:${REVEAL}s`))}`;
  } },

  { id: 'Share card', label: '', bg: '#f2f5f3', fg: '#101411', via: 'up', energy: 4, stop: 'end', html: d => `${title('Share your year', { size: 6.6, style: 'line-height:44px;margin-top:-48px;margin-right:72px;white-space:nowrap' })}
    <div class="show">${air('loose', ['#5fed83', '#5b21c9', '#ff80d2'])}${picture(burst(16, ['#08872b', '#ff80d2', '#5b21c9', '#da7210', '#0040a7'], 'top:45%;--d:.45s'))}<canvas class="card arrive" width="1080" height="1920" role="img" aria-label="Share card"></canvas></div>
    <div class="buttons in" style="--d:.5s" role="group" aria-label="Card layout">${cardLayouts(d).map((name, i) => `<button type="button" data-layout="${i}">${name}</button>`).join('')}</div>
    <div class="buttons in" style="--d:.6s"><button type="button" class="save main-button">Save image</button><button type="button" class="share main-button" hidden>Share</button><button type="button" class="replay">Replay</button></div>` },
];

const inkOf = (s, d) => typeof s.fg === 'function' ? s.fg(d) : s.fg;
const render = (s, d, pick) => `<div class="s" style="background:${s.bare ? d.langs[0].color : s.bg};color:${inkOf(s, d)}"><div class="${s.bare ? 'bare' : 'pad'}">${s.label === '' ? '' : `<p class="k in" style="--d:.05s">${s.label ?? s.id}</p>`}${s.html(d, pick)}</div></div>`;
const shownSlides = d => SLIDES.filter(s => !(s.calendar && d.publicOnly) && !s.when?.(d));
