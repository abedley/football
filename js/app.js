(() => {
  const $ = (s) => document.querySelector(s);
  const KEY = 'pixel-gridiron.v1';

  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY));
      if (d && Array.isArray(d.collection)) return d;
    } catch (e) { /* storage unavailable */ }
    return { collection: [], opened: 0 };
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
  }
  const state = load();

  document.body.style.backgroundImage = `url(${PixelArt.grassTile()})`;

  function show(id) {
    if (id !== 'screen-field' && window.Iso) Iso.stop();
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    window.scrollTo(0, 0);
  }

  function updateCounts() {
    $('#col-count').textContent = state.collection.length;
    $('#home-stats').textContent = state.opened
      ? `PACKS OPENED: ${state.opened} · ROSTER: ${state.collection.length}`
      : '5 PLAYERS PER PACK. KEEP ONE.';
  }

  const styleTag = (p) => (p.look.vintage ? 'VINTAGE · ' : p.look.graffiti ? 'GRAFFITI · ' : '');

  function makeCard(p, { down = false, idle = false, max = 14, drag = false } = {}) {
    const art = PixelArt.cardArt(p);
    const el = document.createElement('div');
    el.className = 'card' + (down ? ' down' : '') + (drag ? ' drag' : '');
    el.innerHTML =
      '<div class="card-shadow"></div><div class="card-tilt"><div class="card-flip">' +
      '<div class="face front"><img alt="" draggable="false"><div class="foil"></div><div class="glare"></div></div>' +
      '<div class="face back"><img alt="" draggable="false"><div class="glare"></div></div>' +
      '</div></div>';
    const front = el.querySelector('.front img');
    front.src = art.front;
    front.alt = `${p.first} ${p.last}, ${p.pos.name}, ${p.overall} overall, ${p.rarity}`;
    el.querySelector('.back img').src = PixelArt.backArt();
    el.querySelector('.back img').alt = 'Face-down card';
    const foil = el.querySelector('.foil');
    foil.style.webkitMaskImage = `url(${art.mask})`;
    foil.style.maskImage = `url(${art.mask})`;
    el.style.setProperty('--foil', p.look.vintage ? 0.1 : p.look.graffiti ? 0.6 : p.foil);
    if (p.glow) el.style.setProperty('--glowc', p.glow);
    Tilt.attach(el, { idle, max });
    return el;
  }

  // ---------- home / pack ----------
  let busy = false;
  const packArt = PixelArt.packArt();

  function buildPack() {
    const stage = $('#pack-stage');
    stage.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'card pack drag';
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', 'Open a pack');
    el.style.setProperty('--tear', (packArt.tearFrac * 100).toFixed(2) + '%');
    el.style.setProperty('--foil', 0.35);
    el.innerHTML =
      '<div class="card-shadow"></div><div class="card-tilt">' +
      '<img class="pack-body" alt=""><img class="pack-top" alt=""><div class="foil"></div><div class="glare"></div></div>';
    el.querySelectorAll('img').forEach((i) => { i.src = packArt.url; });
    Tilt.attach(el, { idle: true, max: 16 });
    el.addEventListener('click', () => openPack(el));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPack(el); }
    });
    stage.appendChild(el);
  }

  function openPack(el) {
    if (busy) return;
    busy = true;
    const players = Players.pack(5);
    el.classList.add('shaking');
    setTimeout(() => { el.classList.remove('shaking'); el.classList.add('tearing'); }, 650);
    setTimeout(() => el.classList.add('opened'), 1150);
    setTimeout(() => { busy = false; deal(players); }, 1550);
  }

  // ---------- reveal + pick ----------
  let current = [];

  function deal(players) {
    state.opened++;
    save();
    updateCounts();
    current = players.map((p) => ({ p, revealed: false, slot: null, card: null }));
    const deck = $('#deal');
    deck.innerHTML = '';
    current.forEach((c, i) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.style.setProperty('--i', i);
      const card = makeCard(c.p, { down: true, max: 12 });
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', 'Face-down card. Reveal.');
      const tag = document.createElement('div');
      tag.className = 'tag r-' + c.p.rarity.toLowerCase();
      tag.textContent = `${styleTag(c.p)}${c.p.rarity.toUpperCase()} ${c.p.overall}`;
      slot.append(card, tag);
      deck.appendChild(slot);
      c.slot = slot; c.card = card; c.tag = tag;
      const act = () => (c.revealed ? inspect(c.p, { pick: true }) : reveal(c));
      card.addEventListener('click', act);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); }
      });
    });
    $('#open-caption').textContent = 'Tap to reveal';
    $('#btn-reveal-all').hidden = false;
    show('screen-open');
  }

  function reveal(c) {
    if (c.revealed) return;
    c.revealed = true;
    c.card.classList.remove('down');
    c.card.setAttribute('aria-label', `${c.p.first} ${c.p.last}, ${c.p.rarity}. Inspect.`);
    setTimeout(() => {
      c.tag.classList.add('show');
      if (c.p.rarityRank >= 2) c.card.classList.add('glow');
    }, 350);
    if (current.every((x) => x.revealed)) {
      $('#open-caption').textContent = 'Pick one to keep';
      $('#btn-reveal-all').hidden = true;
    }
  }

  $('#btn-reveal-all').addEventListener('click', () => {
    current.filter((c) => !c.revealed).forEach((c, i) => setTimeout(() => reveal(c), i * 180));
  });

  // ---------- inspect modal ----------
  let inspecting = null;

  function inspect(p, { pick = false, entry = null } = {}) {
    inspecting = { p, entry };
    const stage = $('#inspect-stage');
    stage.innerHTML = '';
    stage.appendChild(makeCard(p, { idle: true, max: 20, drag: true }));
    $('#inspect-info').innerHTML =
      `<div class="name">${p.first.toUpperCase()} ${p.last.toUpperCase()}</div>` +
      `<div>#${p.number} · ${p.pos.name.toUpperCase()}</div>` +
      `<div>${p.team.name.toUpperCase()}</div>` +
      `<div class="rar">${styleTag(p)}${p.rarity.toUpperCase()} · ${p.overall} OVR</div>` +
      `<div>${p.stats.map(([k, v]) => `${k} ${v}`).join(' · ')}</div>`;
    $('#btn-pick').hidden = !pick;
    const rel = $('#btn-release');
    rel.hidden = !entry;
    rel.textContent = 'RELEASE';
    rel.dataset.armed = '';
    $('#inspect').hidden = false;
    (pick ? $('#btn-pick') : $('#btn-close')).focus({ preventScroll: true });
  }
  function closeInspect() {
    $('#inspect').hidden = true;
    $('#inspect-stage').innerHTML = '';
    inspecting = null;
  }
  $('#btn-close').addEventListener('click', closeInspect);
  $('#inspect').addEventListener('click', (e) => { if (e.target.id === 'inspect') closeInspect(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && inspecting) closeInspect(); });

  $('#btn-pick').addEventListener('click', () => {
    if (!inspecting) return;
    const p = inspecting.p;
    closeInspect();
    sign(p);
  });

  $('#btn-release').addEventListener('click', (e) => {
    const b = e.currentTarget;
    if (!inspecting || !inspecting.entry) return;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'TAP TO CONFIRM'; return; }
    state.collection = state.collection.filter((x) => x !== inspecting.entry);
    save();
    closeInspect();
    updateCounts();
    renderCollection();
  });

  function sign(p) {
    state.collection.push({ seed: p.seed, t: Date.now() });
    save();
    updateCounts();
    current.forEach((c) => c.slot.classList.add(c.p.seed === p.seed ? 'chosen' : 'gone'));
    setTimeout(() => {
      const stage = $('#signed-stage');
      stage.innerHTML = '';
      stage.appendChild(makeCard(p, { idle: true, max: 20, drag: true }));
      $('#signed-caption').innerHTML = `Signed<br>${p.first} ${p.last}!`;
      show('screen-signed');
    }, 750);
  }

  // ---------- collection ----------
  const POS_ORDER = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'CB', 'S', 'K'];

  function renderCollection() {
    const grid = $('#col-grid');
    grid.innerHTML = '';
    const items = state.collection.map((e) => ({ e, p: Players.generate(e.seed) }));
    const mode = $('#sort').value;
    if (mode === 'new') items.sort((a, b) => b.e.t - a.e.t);
    if (mode === 'ovr') items.sort((a, b) => b.p.overall - a.p.overall);
    if (mode === 'pos') items.sort((a, b) => POS_ORDER.indexOf(a.p.pos.id) - POS_ORDER.indexOf(b.p.pos.id) || b.p.overall - a.p.overall);
    for (const { e, p } of items) {
      const card = makeCard(p, { max: 12 });
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      const open = () => inspect(p, { entry: e });
      card.addEventListener('click', open);
      card.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); open(); }
      });
      grid.appendChild(card);
    }
    $('#col-empty').hidden = items.length > 0;
  }
  $('#sort').addEventListener('change', renderCollection);

  function goHome() { buildPack(); updateCounts(); show('screen-home'); }
  function goCollection() { renderCollection(); show('screen-collection'); }
  function goField() {
    show('screen-field');
    const list = state.collection.map((e) => Players.generate(e.seed)).sort((x, y) => y.overall - x.overall);
    Iso.start(list, $('#field'), $('#field-hud'));
  }

  $('#nav-home').addEventListener('click', goHome);
  $('#nav-col').addEventListener('click', goCollection);
  $('#nav-field').addEventListener('click', goField);
  $('#btn-again').addEventListener('click', goHome);
  $('#btn-to-col').addEventListener('click', goCollection);

  goHome();
})();
