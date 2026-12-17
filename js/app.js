/*
 * The Engineer’s Toolbox: views, sidebar, search, print and copy.
 *
 * The page shows one view at a time, picked from the app bar (header tabs on
 * desktop, a bottom bar on phones):
 *   #home            saved and recent tools, and a tile for every section
 *   #search          the search view (also shown while typing)
 *   #calcs           every calculator and decoder
 *   #saved           starred sections and calculators (kept in localStorage)
 *   #<section-id>    one reference section (e.g. #tap-drills)
 *   #<table-id>      the section holding that table, scrolled to it (e.g. #tap-unc)
 * Typing in the search box shows a results view; picking a result opens the
 * section and highlights the matching row.
 */
{
  const WR = window.WR;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Normalise text for searching: lower case, × → x, "M8 × 1.25" → "m8x1.25", drop inch marks
  const norm = s => String(s).toLowerCase().replace(/×/g, 'x').replace(/(\d)\s*x\s*(\d)/g, '$1x$2')
    .replace(/[″"]/g, '').replace(/\s+/g, ' ');
  const isNum = c => typeof c === 'string' && /^[\s\d.,–\-−+/#≈≤≥°%:|]+$/.test(c) && /\d/.test(c);
  const SITE = 'The Engineer’s Toolbox';
  const S = WR.sections;

  /* ---------- rendering ---------- */
  const tables = {};
  const cellHTML = c => {
    if (Array.isArray(c)) return `${esc(c[0])}<small>${esc(c[1])}</small>`;
    if (c && typeof c === 'object') return `<i class="sw" style="background:${esc(c.sw)}"></i>${esc(c.t)}`;
    return esc(c);
  };
  const cellText = c => (Array.isArray(c) ? c.join(' ') : c && typeof c === 'object' ? c.t : String(c));
  const numCell = c => isNum(Array.isArray(c) ? c[0] : c);
  const STAR = '<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="m12 3.5 2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/></svg>';
  const starBtn = (id, title, label = '') => `<button type="button" class="star" data-save="${id}" aria-pressed="false" aria-label="Save ${esc(title)}" title="Save to your home screen">${STAR}${label ? `<span>${label}</span>` : ''}</button>`;
  const acts = (extra = '') => `<span class="acts">${extra}<button type="button" class="btn sm" data-act="print">Print</button></span>`;

  function blockHTML(b, sec) {
    switch (b.t) {
      case 'p': return `<p class="blk" data-kind="p">${b.html}</p>`;
      case 'html': return `<div class="blk" data-kind="html"${b.id ? ` id="${b.id}"` : ''}>${b.html}</div>`;
      case 'note': return `<p class="blk callout" data-kind="note">${b.html}</p>`;
      case 'list': return `<div class="blk" data-kind="list" id="${blockId(b, sec)}"><h3>${esc(b.title)}</h3><ul>${b.items.map(i => `<li>${i}</li>`).join('')}</ul></div>`;
      case 'code': return `<figure class="blk code" data-kind="code" id="${sec.id}-code"><figcaption><h3>${esc(b.title)}</h3>${acts('<button type="button" class="btn sm" data-act="copycode">Copy</button>')}</figcaption><pre><code>${esc(b.code)}</code></pre></figure>`;
      case 'calc': {
        const c = WR.calcs[b.name];
        return `<div class="blk calc" data-kind="calc" data-calc="${b.name}" id="calc-${b.name}"><div class="calc-h"><h3>${esc(c.title)}</h3>${starBtn('calc-' + b.name, c.title)}</div>${c.html}</div>`;
      }
      case 'table': {
        tables[b.id] = b;
        const head = b.cols.map(c => `<th scope="col">${esc(c)}</th>`).join('');
        const body = b.rows.map(r => `<tr>${r.map((c, i) => `<td data-l="${esc(b.cols[i])}"${numCell(c) ? ' class="n"' : ''}>${cellHTML(c)}</td>`).join('')}</tr>`).join('');
        return `<figure class="blk tbl" data-kind="table" id="${b.id}">
          <figcaption><h3>${esc(b.title)}</h3>${acts('<button type="button" class="btn sm" data-act="copy">Copy CSV</button>')}</figcaption>
          <div class="tw"><table class="${b.stack ? 'stack' : ''}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>
          ${b.note ? `<p class="note">${b.note}</p>` : ''}</figure>`;
      }
    }
    return '';
  }
  const blockTitle = b => (b.t === 'calc' ? WR.calcs[b.name].title : b.title);
  const blockId = (b, sec) => (b.t === 'html' ? b.id || null : b.t === 'table' ? b.id : b.t === 'calc' ? 'calc-' + b.name : b.t === 'code' ? sec.id + '-code'
    : b.t === 'list' ? b.id || `${sec.id}-${b.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : null);

  const host = $('#sections');
  host.innerHTML = S.map((s, i) => {
    const prev = S[i - 1], next = S[i + 1];
    const jumps = s.blocks.filter(b => blockId(b, s) && blockTitle(b)).map(b => `<a href="#${blockId(b, s)}">${esc(blockTitle(b))}</a>`);
    return `
    <section class="sec view" id="${s.id}" data-title="${esc(s.title)}" aria-labelledby="h-${s.id}" hidden>
      <header class="sec-h">
        <div><p class="crumb"><a href="#home">Home</a> / Section ${i + 1} of ${S.length}</p><h2 id="h-${s.id}">${esc(s.title)}</h2></div>
        <span class="sec-btns">${starBtn(s.id, s.title, 'Save')}<button type="button" class="btn" data-act="print-sec">Print section</button></span>
      </header>
      <p class="lede">${s.summary}</p>
      ${jumps.length > 2 ? `<nav class="jump" aria-label="On this page">${jumps.join('')}</nav>` : ''}
      ${s.blocks.map(b => blockHTML(b, s)).join('')}
      <nav class="pager" aria-label="Previous and next section">
        ${prev ? `<a href="#${prev.id}" class="prev"><small>Previous</small>${esc(prev.title)}</a>` : '<span></span>'}
        ${next ? `<a href="#${next.id}" class="next"><small>Next</small>${esc(next.title)}</a>` : ''}
      </nav>
    </section>`;
  }).join('');

  for (const el of $$('[data-calc]')) {
    try { WR.calcs[el.dataset.calc].init(el); }
    catch (e) { console.error('Calculator failed:', el.dataset.calc, e); }
  }

  /* ---------- icons, saved and recent ---------- */
  const ICON_PATHS = {
    units: '<path d="M3 8h18v8H3z"/><path d="M7 8v3M11 8v4M15 8v3M19 8v4"/>',
    drills: '<path d="M9 3h6v5l-1 2v8l-2 3-2-3v-8l-1-2z"/><path d="M10 13l4-2M10 17l4-2"/>',
    'tap-drills': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5" stroke-dasharray="2.5 2"/>',
    threads: '<path d="M7 3v18M17 3v18"/><path d="M7 6l10 3M7 10l10 3M7 14l10 3"/>',
    speeds: '<path d="M4 16a8 8 0 1 1 16 0"/><path d="M12 16l4.5-5"/><circle cx="12" cy="16" r="1.4"/>',
    geometry: '<path d="M4 20h16L4 6z"/><path d="M4 16h4v4"/>',
    triangle: '<path d="M4 20h16V6z"/><path d="M16 20v-4h4"/><path d="M8.5 20a4.5 4.5 0 0 0-1.2-3"/>',
    pcd: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="6.5" r="1.4"/><circle cx="17.5" cy="12" r="1.4"/><circle cx="12" cy="17.5" r="1.4"/><circle cx="6.5" cy="12" r="1.4"/>',
    sinebar: '<path d="M3 20h18"/><path d="M5 16.5 18 9"/><circle cx="6" cy="18" r="1.8"/><circle cx="18" cy="11" r="1.8"/><path d="M16.5 20v-7h3v7"/>',
    keys: '<circle cx="12" cy="12" r="8"/><path d="M10 4.3V8h4V4.3"/>',
    materials: '<path d="M3 15l5-6h13l-5 6z"/><path d="M3 15v4h13v-4M16 19l5-6v-4"/>',
    tapers: '<path d="M3 8l18 2.5v3L3 16z"/>',
    coolants: '<path d="M12 3c3 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-6.5 6-11z"/>',
    gcode: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12"/>',
    hardness: '<path d="M12 3v9"/><path d="M8 9l4 5 4-5"/><path d="M4 20h16M6 16h12"/>',
    gauges: '<path d="M3 7h18M3 12h18M3 17h18"/><path d="M8 4v6M16 9v6M11 14v6"/>',
    torque: '<path d="M4 20l9-9"/><path d="M13 11a4 4 0 1 0 0-.1"/><circle cx="16" cy="8" r="1.4"/>',
    inserts: '<path d="M12 3l8 9-8 9-8-9z"/><circle cx="12" cy="12" r="2.5"/>',
    holders: '<path d="M3 14h12l3-4h3v6h-5l-2 2H3z"/>'
  };
  const icon = (id, size = 24) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[id] || ICON_PATHS.units}</svg>`;
  const plain = h => String(h).replace(/<[^>]+>/g, '');

  // Everything that can be saved or appears in Recent: sections and calculators
  const ITEMS = {};
  S.forEach(s => {
    ITEMS[s.id] = { id: s.id, title: s.title, sub: 'Section', desc: plain(s.summary), icon: s.id };
    s.blocks.filter(b => b.t === 'calc').forEach(b => {
      ITEMS['calc-' + b.name] = { id: 'calc-' + b.name, title: WR.calcs[b.name].title, sub: 'Calculator', desc: s.title, icon: s.id };
    });
  });
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  const readList = k => { try { return (JSON.parse(store.get(k)) || []).filter(id => ITEMS[id]); } catch (e) { return []; } };
  let saved = readList('tb-saved');
  let recent = readList('tb-recent');

  const tile = (it, desc = it.desc) => `<a class="tile" href="#${it.id}"><span class="ico">${icon(it.icon)}</span><b>${esc(it.title)}</b><span>${esc(desc)}</span></a>`;
  $('#cards').innerHTML = S.map((s, i) => `<a href="#${s.id}" style="--i:${i}"><span class="ico">${icon(s.id, 20)}</span><span>${esc(s.title)}</span><svg class="arr" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg></a>`).join('');
  $('#secCount').textContent = `${S.length} sections · tables, charts and calculators`;
  revealReference();

  /* ---------- home: scroll-driven lathe ----------
   * The spindle turns with the scroll position and the carriage moves the tool
   * from the tailstock to the chuck while the figure scrolls up the screen.
   * One passive scroll listener, at most one update per frame, and only while
   * the figure is on screen. Updates touch SVG attributes only, never layout. */
  (() => {
    const fig = $('#lathe'); if (!fig) return;
    const jaws = $$('.lw-jaw', fig), car = $('#lwCarriage'), wheel = $('#lwWheel'), screw = $('#lwScrew');
    const stock = $('#lwStock'), clip = $('#lwClipFull'), stripes = $('#lwStripes'), zOut = $('#lwZ');
    const X0 = 690, X1 = 372, FACE = 336, CUT = 150; // tool tip x at start and end, chuck face (SVG units); length of cut in mm
    let range = 1, measured = false, onScreen = false, queued = false;
    function measure() {
      const r = fig.getBoundingClientRect();
      if (!r.height) return; // home view hidden
      range = Math.max(240, r.bottom + scrollY - 70); // done when the figure has scrolled up under the header
      measured = true;
    }
    function frame() {
      queued = false;
      if (!measured) measure();
      const y = Math.max(0, scrollY), p = Math.min(1, y / range);
      const a = y * 0.8 * Math.PI / 180;
      jaws.forEach((j, i) => { // jaws ride round the chuck face; the ones at the back are dimmed
        const t = a + i * 2.0944;
        j.setAttribute('y', (185.5 + 25 * Math.sin(t)).toFixed(1));
        j.setAttribute('opacity', Math.cos(t) > 0 ? '1' : '0.35');
      });
      stripes.setAttribute('transform', `translate(0 ${((y * 0.5) % 10).toFixed(1)})`);
      screw.setAttribute('stroke-dashoffset', (-y * 0.3).toFixed(1));
      const x = X0 + (X1 - X0) * p, w = (x - FACE).toFixed(1);
      car.setAttribute('transform', `translate(${x.toFixed(1)} 0)`);
      wheel.setAttribute('transform', `translate(-24 279) rotate(${(p * 1440).toFixed(1)})`);
      stock.setAttribute('width', w); clip.setAttribute('width', w);
      zOut.textContent = (-p * CUT).toFixed(1);
    }
    const request = () => { if (onScreen && !queued) { queued = true; requestAnimationFrame(frame); } };
    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', () => { measured = false; request(); }, { passive: true });
    new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; measured = false; request(); }).observe(fig);
  })();
  $('#calcList').innerHTML = Object.values(ITEMS).filter(it => it.sub === 'Calculator').map(it => tile(it, 'In ' + it.desc)).join('');
  scrubCalcs();

  function renderSaved() {
    const tiles = saved.map(id => tile(ITEMS[id], ITEMS[id].sub === 'Calculator' ? 'Calculator · ' + ITEMS[id].desc : ITEMS[id].desc)).join('');
    const empty = `<p class="empty">Nothing saved yet. Tap ${STAR} on any section or calculator to keep it here.</p>`;
    $('#savedList').innerHTML = saved.length ? `<div class="tiles">${tiles}</div>` : empty;
    $('#homeSaved').innerHTML = saved.length
      ? `<div class="home-h"><h2>Saved</h2><a href="#saved">See all</a></div><div class="tiles compact">${saved.slice(0, 6).map(id => tile(ITEMS[id])).join('')}</div>`
      : '';
    $$('[data-save]').forEach(b => {
      const on = saved.includes(b.dataset.save);
      b.setAttribute('aria-pressed', String(on));
      const lbl = $('span', b); if (lbl) lbl.textContent = on ? 'Saved' : 'Save';
    });
  }
  function renderRecent() {
    $('#homeRecent').innerHTML = recent.length
      ? `<div class="home-h"><h2>Recent</h2><button type="button" data-act="clear-recent">Clear</button></div><ul class="recent">${recent.map(id => {
        const it = ITEMS[id];
        return `<li><a href="#${id}">${icon(it.icon, 20)}<span>${esc(it.title)}</span><small>${it.sub === 'Calculator' ? 'Calculator' : ''}</small></a></li>`;
      }).join('')}</ul>`
      : '';
  }
  function addRecent(id) {
    if (!ITEMS[id]) return;
    recent = [id, ...recent.filter(x => x !== id)].slice(0, 5);
    store.set('tb-recent', JSON.stringify(recent));
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-save]');
    if (b) {
      const id = b.dataset.save, on = !saved.includes(id);
      saved = on ? [...saved, id] : saved.filter(x => x !== id);
      store.set('tb-saved', JSON.stringify(saved));
      renderSaved();
      toast(on ? `Saved “${ITEMS[id].title}” to your home screen` : 'Removed from Saved');
      return;
    }
    if (e.target.closest('[data-act="clear-recent"]')) { recent = []; store.set('tb-recent', '[]'); renderRecent(); }
  });

  /* ---------- views and routing ---------- */
  const q = $('#q');
  const views = $$('.view');
  let pendingRow = null; // { table, row } to highlight after navigating from a search result

  const NAV_FOR = { home: 'home', results: 'search', calcs: 'calcs', saved: 'saved', settings: 'settings' };
  let shownId = null; // the view on screen, so only a real change animates
  function showView(id) {
    views.forEach(v => { v.hidden = v.id !== id; });
    // Sections and calculators keep the tab they were opened from (stored on the history entry)
    const nav = NAV_FOR[id] || (history.state && history.state.tab) || 'home';
    $$('[data-nav]').forEach(a => {
      const on = a.dataset.nav === nav;
      a.classList.toggle('on', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (id === 'home') { renderSaved(); renderRecent(); if (revealReference.update) revealReference.update(); }
    if (id === 'calcs' && scrubCalcs.update) scrubCalcs.update();
    $('#searchIntro').hidden = !(id === 'results' && !q.value.trim());
    $('#status').hidden = !$('#searchIntro').hidden;
    if (id === 'results' && !q.value.trim()) { resultList.innerHTML = ''; none.hidden = true; }
    const v = document.getElementById(id);
    if (shownId && shownId !== id) { v.classList.remove('v-in'); void v.offsetWidth; v.classList.add('v-in'); }
    shownId = id;
    updateBrand();
    document.title = id === 'home' ? SITE : id === 'results' ? `Search · ${SITE}` : `${v.dataset.title} · ${SITE}`;
  }

  /* ---------- header logo: home link on wide screens, back button on phones ---------- */
  const brand = $('.brand');
  const phone = matchMedia('(max-width: 560px)');
  // Each history entry made inside the app carries its depth, so Back never leaves the site
  const depth = () => (history.state && history.state.d) || 0;
  let lastDepth = depth();
  let lastTab = 'home';
  function markDepth() {
    if (!depth()) history.replaceState({ ...(history.state || {}), d: lastDepth + 1 }, '');
    lastDepth = depth();
  }
  // Search results typed into the box are shown without a hash change
  const searchOpen = () => !document.getElementById('results').hidden && location.hash !== '#search';
  // On the Home screen itself the logo shows (there is nowhere further back
  // to go); everywhere else on a phone it is the Back arrow.
  const onHome = () => { const c = views.find(v => !v.hidden); return !!c && c.id === 'home' && !searchOpen(); };
  function updateBrand() {
    const back = phone.matches && !onHome();
    brand.classList.toggle('is-back', back);
    brand.setAttribute('aria-label', back ? 'Back' : `${SITE} home`);
    brand.removeAttribute('aria-disabled');
  }
  brand.addEventListener('click', e => {
    if (!phone.matches) return; // wide screens: plain link to #home
    e.preventDefault();
    if (onHome()) { scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    if (searchOpen()) { q.value = ''; updateClear(); showView(lastView); }
    else if (depth() > 1) history.back();
    else go('home'); // opened straight onto a section: Back lands on home
  });
  phone.addEventListener('change', updateBrand);

  function route() {
    markDepth();
    const hash = decodeURIComponent(location.hash.slice(1));
    let view = 'home', target = null;
    const el = hash && document.getElementById(hash);
    if (hash === 'search') view = 'results';
    else if (el && el.classList.contains('view') && el.id !== 'results') view = hash;
    else if (el && el.closest('.view')) { view = el.closest('.view').id; target = el; } // a part of a page, e.g. #theme in Settings
    if (q.value) { q.value = ''; updateClear(); }
    // A tab view sets the tab; anything else inherits the tab of the page it was opened from
    const tab = NAV_FOR[view] || (history.state && history.state.tab) || lastTab;
    if (!history.state || history.state.tab !== tab) history.replaceState({ ...(history.state || {}), tab }, '');
    lastTab = tab;
    showView(view);
    addRecent(target && target.classList.contains('calc') ? target.id : el && el.classList.contains('sec') ? view : null);
    if (view === 'results') { window.scrollTo(0, 0); q.focus({ preventScroll: true }); return; }
    if (pendingRow) {
      const tr = $$('tbody tr', document.getElementById(pendingRow.table))[pendingRow.row];
      pendingRow = null;
      if (tr) { tr.scrollIntoView({ block: 'center' }); flash(tr); return; }
    }
    if (target) { target.scrollIntoView(); flash(target); }
    else window.scrollTo(0, 0);
    // Move focus to the heading for keyboard and screen-reader users, without scrolling
    const h = $('h2', document.getElementById(view)) || $('h1', document.getElementById(view));
    if (h && document.activeElement !== q) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function flash(el) {
    el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
  }
  window.addEventListener('hashchange', route);

  // In-page jump links ("On this page") stay within the current view
  host.addEventListener('click', e => {
    const a = e.target.closest('.jump a');
    if (!a) return;
    e.preventDefault();
    const t = document.getElementById(a.getAttribute('href').slice(1));
    if (t) { t.scrollIntoView({ behavior: 'smooth' }); flash(t); }
  });

  /* ---------- search ---------- */
  const index = S.map(s => {
    const el = document.getElementById(s.id);
    return {
      s,
      ctx: norm([s.title, s.summary.replace(/<[^>]+>/g, ''), s.keywords || ''].join(' ')),
      blocks: $$('.blk', el).map(b => {
        const isTable = b.dataset.kind === 'table';
        const h3 = $('h3', b);
        return {
          id: b.id || s.id, isTable, title: h3 ? h3.textContent : '',
          head: norm(isTable ? h3.textContent + ' ' + $('thead', b).textContent : b.textContent),
          rows: isTable ? $$('tbody tr', b).map(tr => {
            const cells = [...tr.cells].map(td => [...td.childNodes].map(n => n.textContent).join(' ').trim());
            return { cells, text: norm(cells.join(' | ')) };
          }) : []
        };
      })
    };
  });

  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Numbers match whole: "M8" does not match "M80", "1/4" does not match "11/4"
  const tests = query => norm(query).trim().split(' ').filter(Boolean).map(t =>
    new RegExp((/^\d/.test(t) ? '(?:^|[^\\d./])' : '') + reEsc(t) + (/\d$/.test(t) ? '(?![.]?\\d)' : '')));
  const all = (ts, s) => ts.every(r => r.test(s));
  const ROWS_PER_TABLE = 6;

  function findHits(ts) {
    const out = [];
    for (const X of index) {
      const parts = [];
      for (const B of X.blocks) {
        if (B.isTable) {
          if (all(ts, B.head)) { parts.push({ kind: 'table', B }); continue; }
          const rows = [];
          B.rows.forEach((r, i) => { if (all(ts, B.head + ' ' + r.text)) rows.push(i); });
          if (rows.length) parts.push({ kind: 'rows', B, rows });
        } else if (B.title && all(ts, B.head)) parts.push({ kind: 'block', B });
      }
      if (parts.length || all(ts, X.ctx)) out.push({ X, parts, secHit: all(ts, X.ctx) });
    }
    // Sections whose own contents matched come first
    return out.sort((a, b) => (b.parts.length > 0) - (a.parts.length > 0));
  }

  const resultList = $('#resultList'), status = $('#status'), none = $('#noResults');
  let lastView = 'home';
  function renderResults() {
    const ts = tests(q.value);
    updateClear();
    if (!ts.length) { // the Search tab keeps its intro; otherwise go back to wherever the user was
      if (!document.getElementById('results').hidden) showView(location.hash === '#search' ? 'results' : lastView);
      return;
    }
    const current = views.find(v => !v.hidden);
    if (current && current.id !== 'results') lastView = current.id;
    showView('results');
    $('#searchIntro').hidden = true; status.hidden = false;
    const hits = findHits(ts);
    let rowCount = 0;
    resultList.innerHTML = hits.map(({ X, parts }) => {
      const items = parts.map(p => {
        if (p.kind === 'rows') {
          rowCount += p.rows.length;
          const shown = p.rows.slice(0, ROWS_PER_TABLE).map(i =>
            `<li><button type="button" class="hit" data-table="${p.B.id}" data-row="${i}"><b>${esc(p.B.rows[i].cells[0])}</b><span>${esc(p.B.rows[i].cells.slice(1).join(' · '))}</span></button></li>`).join('');
          const more = p.rows.length > ROWS_PER_TABLE ? `<li><a class="more" href="#${p.B.id}">${p.rows.length - ROWS_PER_TABLE} more in this table</a></li>` : '';
          return `<div class="rgroup"><a class="rtitle" href="#${p.B.id}">${esc(p.B.title)}</a><ul>${shown}${more}</ul></div>`;
        }
        const what = p.kind === 'table' ? `Whole table · ${p.B.rows.length} rows` : 'Calculator or notes';
        return `<div class="rgroup"><a class="rtitle" href="#${p.B.id}">${esc(p.B.title)} <small>${what}</small></a></div>`;
      }).join('');
      return `<article class="rsec"><h3><a href="#${X.s.id}">${esc(X.s.title)}</a></h3>${items || '<p class="hint">This section matches by topic.</p>'}</article>`;
    }).join('');
    status.textContent = hits.length
      ? `${hits.length} section${hits.length > 1 ? 's' : ''}${rowCount ? ` · ${rowCount} matching row${rowCount > 1 ? 's' : ''}` : ''} for “${q.value.trim()}”. Press Enter to open the first.`
      : '';
    none.hidden = hits.length > 0;
  }
  function updateClear() { $('#qClear').hidden = !q.value; }

  resultList.addEventListener('click', e => {
    const b = e.target.closest('.hit');
    if (!b) return;
    pendingRow = { table: b.dataset.table, row: +b.dataset.row };
    go(b.dataset.table);
  });
  // Navigate even when the hash is already the target (hashchange would not fire)
  function go(id) { if (location.hash === '#' + id) route(); else location.hash = id; }
  resultList.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (a && location.hash === a.getAttribute('href')) { e.preventDefault(); route(); }
  });

  // Search tab: focus inside the tap itself, so phones open the keyboard
  $$('[data-nav="search"]').forEach(a => a.addEventListener('click', () => q.focus()));
  let timer;
  q.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(renderResults, 120); });
  q.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault(); renderResults();
      const first = $('.hit, .rtitle, .rsec h3 a', resultList);
      if (first) first.click();
    }
    if (e.key === 'Escape') { q.value = ''; renderResults(); }
  });
  $('#qClear').addEventListener('click', () => { q.value = ''; renderResults(); q.focus(); });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); }
  });
  $$('[data-q]').forEach(b => b.addEventListener('click', () => { q.value = b.dataset.q; renderResults(); q.focus(); }));

  /* ---------- copy, print ---------- */
  const toastEl = $('#toast');
  let toastTimer;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
  }
  async function copyText(text, what) {
    try { await navigator.clipboard.writeText(text); toast(`${what} copied`); return; } catch (e) { /* fall back */ }
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    toast(ok ? `${what} copied` : 'Copy is blocked here: select the table and copy by hand');
  }
  const csv = b => [b.cols, ...b.rows].map(r => r.map(c => {
    const v = cellText(c); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
  }).join(',')).join('\n');

  const printArea = $('#print-area');
  function printEl(el, title) {
    const clone = el.cloneNode(true);
    clone.hidden = false;
    $$('button, .acts, .calc, .jump, .pager, .crumb', clone).forEach(n => n.remove());
    $$('[id]', clone).forEach(n => n.removeAttribute('id'));
    printArea.innerHTML = `<h1>${esc(title)}</h1>`;
    printArea.appendChild(clone);
    printArea.insertAdjacentHTML('beforeend', `<p class="pfoot">${SITE} · printed ${new Date().toLocaleDateString()} · Approximate values for guidance only. Verify against current standards and manufacturer data.</p>`);
    document.body.classList.add('printing');
    try { window.print(); } catch (e) { toast('Printing is not available here. Open the page directly in your browser.'); }
  }
  window.addEventListener('afterprint', () => { document.body.classList.remove('printing'); printArea.innerHTML = ''; });

  host.addEventListener('click', e => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const act = btn.dataset.act;
    if (act === 'copy') { const fig = btn.closest('figure'); copyText(csv(tables[fig.id]), 'Table'); }
    else if (act === 'copycode') { copyText($('code', btn.closest('figure')).textContent, 'Code'); }
    else if (act === 'print') { const fig = btn.closest('figure'); printEl(fig, $('h3', fig).textContent); }
    else if (act === 'print-sec') { const sec = btn.closest('section'); printEl(sec, $('h2', sec).textContent); }
  });

  /* ---------- offline and install ---------- */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline cache unavailable:', e));
  }
  const inst = $('#install');
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const dismissed = () => store.get('tb-install-dismissed') === '1';
  const showInstall = html => { inst.innerHTML = `${html}<button type="button" class="btn ghost" data-act="install-no">Not now</button>`; inst.hidden = false; };
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); deferred = e;
    if (!dismissed()) showInstall('<p><b>Install the Toolbox app.</b> Opens from your home screen and works offline in the workshop.</p><button type="button" class="btn" data-act="install">Install</button>');
  });
  if (!standalone && !dismissed() && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
    showInstall('<p><b>Add the Toolbox to your home screen.</b> In Safari, tap Share, then “Add to Home Screen”. It works offline.</p>');
  }
  inst.addEventListener('click', async e => {
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'install' && deferred) { deferred.prompt(); await deferred.userChoice; deferred = null; }
    else store.set('tb-install-dismissed', '1');
    inst.hidden = true;
  });
  window.addEventListener('appinstalled', () => { inst.hidden = true; });

  // Each view starts at the top; the browser must not restore an old scroll position on reload
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  /* ---------- themes (colours live in css/styles.css under :root[data-theme=…]) ---------- */
  // Home: the Reference block is tied to scroll position, like the lathe above it.
  // Each part (heading, accent bar, every row) gets a 0–1 progress from where it
  // sits on screen: it builds in as it rises past the bottom edge and unwinds as
  // you scroll back up. Rows further right start a touch later, so the grid
  // fills on a slight diagonal. The section count follows the heading. Only runs
  // while Home is showing and the block is near the screen; one rAF per scroll.
  // Off under reduced motion (everything just shows).
  function revealReference() {
    const head = $('#refHead'), count = $('#secCount'), home = head && head.closest('.view');
    if (!head || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const text = count.textContent, n = S.length, rest = text.slice(String(n).length);
    const rows = [...$('#cards').children];
    let near = true, queued = false, lastN = -1;
    const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;
    function update() {
      queued = false;
      if (home.hidden || !near) return;
      const vh = innerHeight, vw = innerWidth, span = Math.min(vh * .28, 260);
      const hr = head.getBoundingClientRect();
      const pr = rows.map(r => { const b = r.getBoundingClientRect(); return clamp((vh - b.top - (b.left / vw) * 70) / span); });
      const ph = clamp((vh - hr.top) / span);
      home.style.setProperty('--rh', ph.toFixed(3));
      rows.forEach((r, i) => r.style.setProperty('--rp', pr[i].toFixed(3)));
      const k = Math.round(n * (1 - Math.pow(1 - ph, 3)));
      if (k !== lastN) { lastN = k; count.textContent = k + rest; }
    }
    const request = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    home.classList.add('ref-scrub');
    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', request, { passive: true });
    if ('IntersectionObserver' in window) {
      const seen = new Set();
      const io = new IntersectionObserver(es => {
        es.forEach(e => e.isIntersecting ? seen.add(e.target) : seen.delete(e.target));
        near = seen.size > 0; request();
      }, { rootMargin: '25% 0px' });
      io.observe(head); io.observe($('#cards'));
    }
    revealReference.update = request;
    request();
  }

  // Calcs tab, phones only: the same scroll-tied reveal as the home Reference
  // rows. Each calculator tile slides up and fades in as it rises past the
  // bottom of the screen and unwinds when you scroll back up. Tiles already on
  // screen when the tab opens are shown in full. Desktop (900px and up, header
  // tabs) and reduced motion get the plain list.
  function scrubCalcs() {
    const view = $('#calcs'), tiles = [...$('#calcList').children];
    const phone = matchMedia('(max-width: 899px)');
    if (!tiles.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let near = true, queued = false;
    const clamp = x => x < 0 ? 0 : x > 1 ? 1 : x;
    function update() {
      queued = false;
      view.classList.toggle('calc-scrub', phone.matches);
      if (!phone.matches || view.hidden || !near) return;
      const vh = innerHeight, vw = innerWidth, span = Math.min(vh * .28, 260);
      const p = tiles.map(t => { const b = t.getBoundingClientRect(); return clamp((vh - b.top - (b.left / vw) * 70) / span); });
      tiles.forEach((t, i) => t.style.setProperty('--rp', p[i].toFixed(3)));
    }
    const request = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', request, { passive: true });
    if (phone.addEventListener) phone.addEventListener('change', request);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([e]) => { near = e.isIntersecting; request(); }, { rootMargin: '25% 0px' }).observe($('#calcList'));
    }
    scrubCalcs.update = request;
    request();
  }

  const THEMES = [
    { k: 'daylight', name: 'Studio Daylight', mood: 'Off-white and lime: the original look, brightened.', c: { bg: '#f6f6f2', card: '#ffffff', fill: '#c6f432', ink: '#111111', tile: '#e8ebe1', body: '#3a3d3f' } },
    { k: 'paper', name: 'Drafting Paper', mood: 'Warm paper and drafting blue, like a clean technical drawing.', c: { bg: '#f4f2ec', card: '#ffffff', fill: '#1f57b3', ink: '#1a1d22', tile: '#e3eaf4', body: '#4b5a6b' } },
    { k: 'aluminium', name: 'Brushed Aluminium', mood: 'Cool machined greys with safety orange for anything you press.', c: { bg: '#e6e9ec', card: '#f8f9fa', fill: '#f26b1d', ink: '#14181d', tile: '#d5dbe1', body: '#56606b' } },
    { k: 'green', name: 'Machine Green', mood: 'Pale sage and classic machine-tool green.', c: { bg: '#ecf0eb', card: '#ffffff', fill: '#2b6649', ink: '#17201a', tile: '#dce5da', body: '#3e6e56' } },
    { k: 'slate', name: 'Slate Workshop', mood: 'The darker option: soft blue-grey with lime, never pure black.', c: { bg: '#2b3139', card: '#353c46', fill: '#c6f432', ink: '#f1f3f5', tile: '#232930', body: '#4a535e' } }
  ];
  const themeOf = k => THEMES.find(t => t.k === k) || THEMES[0];
  const TICK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
  $('#themeList').innerHTML = THEMES.map(t => `<label class="theme-opt"><input type="radio" name="theme" value="${t.k}">
    <span class="tprev" aria-hidden="true" style="--p-bg:${t.c.bg};--p-card:${t.c.card};--p-fill:${t.c.fill};--p-ink:${t.c.ink};--p-tile:${t.c.tile};--p-body:${t.c.body}"><i class="t1"></i><i class="t2"></i><span class="tt"></span><span class="tc"><span></span><span></span></span></span>
    <span class="tname">${esc(t.name)}${TICK}</span><span class="tmood">${esc(t.mood)}</span></label>`).join('');
  function showTheme(k) {
    const t = themeOf(k);
    document.documentElement.dataset.theme = t.k;
    $('meta[name=theme-color]').setAttribute('content', t.c.bg);
    $('#themeName').textContent = t.name;
    $$('input[name=theme]').forEach(i => { i.checked = i.value === t.k; });
    return t;
  }
  $('#themeList').addEventListener('change', e => {
    if (e.target.name !== 'theme') return;
    document.documentElement.classList.add('theme-fade'); // cross-fade the colours, then drop the rule
    clearTimeout(showTheme.fade); showTheme.fade = setTimeout(() => document.documentElement.classList.remove('theme-fade'), 450);
    const t = showTheme(e.target.value);
    try { localStorage.setItem('tb-theme', t.k); } catch (err) { /* private mode: applies for this visit only */ }
    toast(`Theme: ${t.name}`);
  });
  showTheme(document.documentElement.dataset.theme);

  route();
}
