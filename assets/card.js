const CARD_THEMES = [
  { bg: '#0d1117', fg: '#f0f6fc', soft: '#9da7b3', squares: ['#196c2e', '#56d364', '#033a16'] },
  { bg: '#5fed83', fg: '#0a241b', soft: '#0a241b', squares: ['#4bd06f', '#0a241b', '#4bd06f'] },
  { bg: '#5b21c9', fg: '#ffffff', soft: '#e6d9ff', squares: ['#4a17ab', '#5fed83', '#7a45e0'] },
];
// Other apps cover the top and bottom 250 px of a story image, so only these squares go there.
const CARD_SQUARES = [[-60, -70, 250, 0], [214, 40, 96, 2], [912, 84, 230, 0], [798, -40, 92, 1], [-40, 1764, 150, 1], [136, 1812, 210, 0], [760, 1850, 110, 2], [896, 1730, 270, 0]];

function drawCard(ctx, d, layout) {
  const theme = CARD_THEMES[layout], LEFT = 86, WIDTH = 908, words = [];
  const square = (x, y, size, color) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, size * .18);
    ctx.fill();
  };
  const text = (value, x, y, size, { color = theme.fg, weight = 700, max = WIDTH, joins = false, spoken = true } = {}) => {
    const font = px => `${weight} ${px}px "Mona Sans", system-ui, sans-serif`;
    ctx.font = font(size);
    const width = ctx.measureText(value).width;
    if (width > max) ctx.font = font(size * max / width);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
    if (!spoken) return;
    if (joins) words.push(`${words.pop()} ${value}`);
    else words.push(value.replace(/\.$/, ''));
  };
  const factList = (top, skip) => {
    const found = facts(d, skip), list = skip && found.length < 2 ? [...found, [d.persona.name, 'personality']] : found;
    const columns = list.length > 2 ? 2 : 1, odd = list.length % columns, pitch = (1600 - top) / Math.ceil(list.length / columns), size = Math.min(124, pitch * .56);
    list.forEach(([value, label], i) => {
      const cell = i && odd ? i + 1 : i, x = LEFT + (cell % columns) * 478, y = top + Math.floor(cell / columns) * pitch + size * .78, max = columns === 1 || i === 0 && odd ? WIDTH : 420;
      text(value, x, y, size, { max });
      text(label, x, y + 50, 38, { color: theme.soft, weight: 500, max, joins: true });
    });
  };
  const halfYear = (from, to, top) => {
    const pitch = 33.5, offset = d.at(from).getDay();
    for (let i = from; i < to; i++) {
      const cell = i - from + offset;
      square(LEFT + Math.floor(cell / 7) * pitch, top + (cell % 7) * pitch, 27.7, LV[d.level(d.days[i] || 0)]);
    }
  };
  const monthColumns = (top, months) => {
    const most = Math.max(...months), pitch = WIDTH / 12;
    months.forEach((n, m) => {
      const height = n && Math.max(1, Math.round(n / most * 4));
      for (let row = 0; row < 4; row++) square(LEFT + m * pitch, top + (3 - row) * pitch, pitch * .84, row < height ? theme.fg : theme.squares[0]);
    });
  };
  const glyphSquares = (left, top, pitch) => GLYPH[d.persona.g].forEach((row, y) => [...row].forEach((v, x) => square(left + x * pitch, top + y * pitch, pitch * .848, theme.squares[v === '1' ? 1 : layout ? 0 : 2])));
  const countSquares = (top, n) => {
    const pitch = WIDTH / 12;
    for (let i = 0; i < 48; i++) square(LEFT + i % 12 * pitch, top + Math.floor(i / 12) * pitch, pitch * .84, i < n ? theme.fg : theme.squares[0]);
  };
  const hourColumns = (top, rows) => {
    const most = d.hours[d.peak], pitch = WIDTH / 24, size = pitch * .84;
    d.hours.forEach((n, h) => {
      const height = n && Math.max(1, Math.round(n / most * rows));
      for (let row = 0; row < rows; row++) square(LEFT + h * pitch, top + (rows - 1 - row) * pitch, size, row < height ? LV[h === d.peak ? 4 : 3] : LV[0]);
      if (h % 6 === 0) text(hh(h), LEFT + h * pitch, top + rows * pitch + 30, 30, { color: theme.soft, weight: 500, spoken: false });
    });
  };

  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, 1080, 1920);
  CARD_SQUARES.forEach(([x, y, size, color]) => square(x, y, size, theme.squares[color]));
  text(`${d.login}, ${d.year}`, LEFT, 306, 52);

  if (layout === 0) {
    const july = HALF_YEAR(d.year), end = Math.round((Date.UTC(d.year + 1, 0, 1) - Date.UTC(d.year, 0, 1)) / 864e5);
    text(d.persona.name, LEFT, 444, 134);
    text(d.persona.card, LEFT, 516, 46, { color: theme.soft, weight: 500 });
    if (!d.publicOnly) {
      halfYear(0, july, 570);
      halfYear(july, end, 826);
    } else if (d.commits) {
      text('Commits by hour', LEFT, 606, 34, { weight: 600 });
      hourColumns(630, 11);
    } else glyphSquares(LEFT, 576, 54);
    factList(1124, 0);
  }
  if (layout === 1) {
    const [n, words, months] = d.publicOnly ? [d.lead.n, d.commits ? `${d.lead.name} in ${pl(d.repoCount, 'repository', 'repositories')}` : d.lead.name, d.commits && d.byCommit.months]
      : [d.total, `${d.total === 1 ? 'contribution' : 'contributions'} on ${pl(d.active, 'day')}`, d.months];
    text(num(n), LEFT, 596, 320);
    text(words, LEFT, 716, 78, { joins: true });
    if (months) monthColumns(776, months);
    else countSquares(776, d.lead.n);
    factList(1124, 1);
  }
  if (layout === 2) {
    text(d.persona.name, LEFT, 446, 150);
    glyphSquares(LEFT, 500, 102.6);
    text(d.persona.card, LEFT, 1502, 62);
    text(`${d.publicOnly ? `${num(d.lead.n)} ${d.lead.name}.${d.prs.merged >= 3 ? ` ${num(d.prs.merged)} pull requests merged.` : ''}` : `${pl(d.total, 'contribution')}. ${d.streak}-day streak.`}${d.langs[0] ? ` Mostly ${d.langs[0].n}.` : ''}`, LEFT, 1576, 44, { weight: 500 });
  }
  text('Unofficial. Not affiliated with GitHub.', LEFT, 1664, 30, { color: theme.soft, weight: 500 });
  return `Share card, ${cardLayouts(d)[layout].toLowerCase()} layout. ${words.join('. ')}.`;
}
