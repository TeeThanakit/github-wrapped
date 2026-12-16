(() => {
  if (typeof document === 'undefined') return;
  const HOLD = 250, COUNT_FROM = 150, COUNT_TIME = 950, SEE_OPTIONS = 600, AFTER_ANSWER = 2200, REVISIT = 6000;
  const PAUSE = 'M6 4.5h4v15H6zM14 4.5h4v15h-4z', SPEAKER = 'M4 9v6h4l5 4.5v-15L8 9z', WAVES = 'M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12', CROSS = 'M16.5 9.5l5 5M21.5 9.5l-5 5';
  const $ = id => document.getElementById(id);
  const d = derive(JSON.parse($('story').textContent)), slides = shownSlides(d), last = slides.length - 1;
  const main = $('main'), stage = $('stage'), live = $('live'), bars = $('progress');
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const music = createMusic(globalThis.AudioContext ?? globalThis.webkitAudioContext);

  let front = $('front'), back = $('back'), current = -1, pick = null, layout = 0;
  let started = false, paused = false, held = false, muted = still;
  let elapsed = 0, limit = Infinity, lastFrame = 0, waiting = false, pressedAt = null, ignoreClick = false, counters = [];

  const fonts = Promise.all([500, 700].map(w => document.fonts.load(`${w} 50px "Mona Sans"`))).catch(() => {});
  // The first text on a canvas is slow, so it is drawn once while the first slide is shown.
  fonts.then(() => drawCard(document.createElement('canvas').getContext('2d'), d, 0));

  const moving = () => started && !paused && !held && !document.hidden;
  const bar = (i, k) => { bars.children[i].firstChild.style.transform = `scaleX(${k.toFixed(4)})`; };
  const button = (el, label, html) => { el.setAttribute('aria-label', label); el.title = label; el.innerHTML = html; };

  function sync() {
    main.classList.toggle('paused', paused || held || document.hidden);
    music.play(moving() && !muted);
    const playing = started && !paused, sounding = started && !muted;
    button($('pause'), playing ? 'Pause' : 'Play', icon(playing ? PAUSE : PLAY));
    button($('sound'), sounding ? 'Turn sound off' : 'Turn sound on', icon(SPEAKER) + icon(sounding ? WAVES : CROSS));
    if (moving() && !still && !waiting) {
      waiting = true;
      lastFrame = performance.now();
      requestAnimationFrame(frame);
    }
  }

  function colour() {
    const s = slides[current];
    main.style.color = s.later && (still || elapsed >= REVEAL * 1000 || front.classList.contains('settled')) ? s.later : inkOf(s, d);
  }

  function frame(now) {
    waiting = false;
    if (!moving()) return;
    elapsed += Math.min(250, now - lastFrame);
    lastFrame = now;
    if (pressedAt !== null && now - pressedAt >= HOLD) {
      held = true;
      settle();
      sync();
      return;
    }
    count();
    if (slides[current].later) colour();
    if (elapsed > 600) back.innerHTML = '';
    if (limit !== Infinity) bar(current, Math.min(1, elapsed / limit));
    if (elapsed >= limit) return show(current + 1);
    waiting = true;
    requestAnimationFrame(frame);
  }

  function count() {
    const k = Math.min(1, Math.max(0, (elapsed - COUNT_FROM) / COUNT_TIME));
    counters.forEach(el => { el.textContent = num(Math.round(Number(el.dataset.n) * (1 - (1 - k) ** 3))); });
    if (k === 1) counters = [];
  }

  // Ends every entrance at once, so a paused slide is always complete.
  function settle() {
    front.classList.add('settled');
    counters.forEach(el => { el.textContent = num(Number(el.dataset.n)); });
    counters = [];
    back.innerHTML = '';
    colour();
  }

  function begin() {
    if (started) return;
    started = true;
    paused = false;
  }

  function go(target) {
    const to = between(target, 0, last);
    if (to === current) return;
    begin();
    show(to);
    music.tap();
  }

  const reading = text => between(3600 + text.split(' ').length * 190, 6000, 9000);

  function show(target) {
    const to = between(target, 0, last), forward = to >= current;
    if (to === current) return sync();
    const s = slides[to], html = render(s, d, pick), text = spoken(html), hadFocus = front.contains(document.activeElement);
    const quiet = still || !moving() && to + current > 0 || current < 0 && to > 0;
    current = to;
    elapsed = 0;
    limit = s.stop === 'answer' ? pick === null ? Infinity : REVISIT : s.stop ? Infinity : s.later ? 9000 : reading(text);

    [front, back] = [back, front];
    front.innerHTML = html;
    front.className = `layer front ${back.innerHTML ? forward ? s.via : 'return' : ''}${quiet ? ' settled' : ''}`;
    back.className = 'layer back';
    if (quiet) back.innerHTML = '';
    counters = quiet ? [] : [...front.querySelectorAll('[data-n]')];
    count();

    main.classList.toggle('cover', s.stop === 'start' && !started);
    document.body.style.setProperty('--bg', s.bg);
    colour();
    slides.forEach((_, i) => bar(i, i < to || i === to && (still || quiet && limit === Infinity) ? 1 : 0));
    live.textContent = `Slide ${to + 1} of ${slides.length}. ${text}`;
    scrollTo(0, 0);
    wire(s);

    $('prev').disabled = to === 0;
    $('next').disabled = to === last;
    if (hadFocus || document.activeElement?.disabled) stage.focus({ preventScroll: true });
    try { history.replaceState(null, '', `#${to + 1}`); } catch { /* Safari limits how often the address can change. */ }

    sync();
    music.scene(s.energy);
    if (s.later && moving() && !still) music.rise(REVEAL);
    if (s.stop === 'end') music.sparkle();
  }

  function wire(s) {
    const click = (selector, f) => { const el = front.querySelector(selector); if (el) el.onclick = f; };
    click('.start', () => { begin(); paused = false; show(1); });
    click('.skip', () => go(current + 1));
    click('.replay', () => { begin(); paused = false; pick = null; show(1); });
    if (s.stop === 'answer' && pick === null) front.querySelectorAll('.opt').forEach(b => { b.onclick = () => answer(Number(b.dataset.hour)); });
    if (s.stop === 'end') shareCard();
  }

  function answer(hour) {
    if (elapsed < SEE_OPTIONS && !front.classList.contains('settled')) return;
    begin();
    pick = hour;
    front.innerHTML = render(slides[current], d, pick);
    front.classList.add('settled');
    elapsed = 0;
    limit = AFTER_ANSWER;
    live.textContent = hour === d.peak ? `Yes. ${hh(d.peak)} is your hour.` : `Not this time. It is ${hh(d.peak)}.`;
    stage.focus({ preventScroll: true });
    sync();
    music[hour === d.peak ? 'right' : 'wrong']();
  }

  function shareCard() {
    const canvas = front.querySelector('canvas'), layouts = [...front.querySelectorAll('[data-layout]')], save = front.querySelector('.save'), send = front.querySelector('.share');
    const name = () => `github-wrapped-${d.year}-${cardLayouts(d)[layout].toLowerCase()}.png`;
    const file = data => new File(data, name(), { type: 'image/png' });
    const choose = to => {
      layout = to;
      layouts.forEach((b, i) => b.setAttribute('aria-pressed', String(i === layout)));
      canvas.setAttribute('aria-label', drawCard(canvas.getContext('2d'), d, layout));
    };
    let reset;
    layouts.forEach((b, i) => { b.onclick = () => choose(i); });
    save.onclick = () => canvas.toBlob(blob => {
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = name();
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
      save.textContent = 'Saved';
      live.textContent = 'Image saved.';
      clearTimeout(reset);
      reset = setTimeout(() => { save.textContent = 'Save image'; }, 2000);
    });
    send.hidden = !navigator.canShare?.({ files: [file([])] });
    send.onclick = () => canvas.toBlob(blob => navigator.share({ files: [file([blob])] }).catch(() => {}));
    fonts.then(() => choose(layout));
  }

  const beforeStart = () => !started && slides[current].stop === 'start';
  const togglePause = () => {
    if (still || beforeStart()) return;
    if (!started) begin();
    else paused = !paused;
    if (paused) settle();
    sync();
  };
  const toggleSound = () => {
    if (beforeStart()) return;
    if (!started && !still) begin();
    else { begin(); muted = !muted; }
    sync();
  };
  $('pause').hidden = still;
  $('pause').onclick = togglePause;
  $('sound').onclick = toggleSound;
  $('prev').onclick = () => go(current - 1);
  $('next').onclick = () => go(current + 1);

  stage.addEventListener('pointerdown', e => {
    ignoreClick = false;
    if (e.button === 0 && !still && !e.target.closest('button')) pressedAt = performance.now();
  });
  const release = () => {
    if (pressedAt !== null && performance.now() - pressedAt >= HOLD) ignoreClick = true;
    pressedAt = null;
    if (!held) return;
    held = false;
    sync();
  };
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) stage.addEventListener(type, release);
  stage.addEventListener('click', e => {
    if (ignoreClick || e.target.closest('button')) return;
    const { stop } = slides[current], box = stage.getBoundingClientRect();
    if (stop === 'end' || beforeStart()) return;
    go(current + (e.clientX - box.left < box.width / 3 ? -1 : 1));
  });

  const KEYS = {
    ArrowRight: () => go(current + 1), PageDown: () => go(current + 1), ArrowLeft: () => go(current - 1), PageUp: () => go(current - 1),
    Home: () => go(0), End: () => go(last), m: toggleSound, p: togglePause,
  };
  addEventListener('keydown', e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey) return;
    const press = e.key === ' ' || e.key === 'Enter';
    if (press && e.target.closest?.('button')) return;
    const action = press ? KEYS.ArrowRight : KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key];
    if (!action) return;
    e.preventDefault();
    action();
  });
  document.addEventListener('visibilitychange', sync);

  bars.innerHTML = slides.map(() => '<i><b></b></i>').join('');
  $('sound').hidden = !music.available;
  show((parseInt(location.hash.slice(1), 10) || 1) - 1);
})();
