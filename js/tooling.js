/*
 * The Engineer’s Toolbox: carbide insert and tool holder identification.
 *
 * Adds two sections ("Carbide insert codes", "Tool holder codes") and two
 * decoders. Loaded after calcs.js (uses WR.calcHelpers) and before app.js.
 *
 * Insert codes follow the ISO 1832 layout and holder codes the ISO 5608
 * (external) and ISO 6261 (boring bar) layouts, with ANSI inch equivalents.
 * Letters after the standard positions (chipbreakers, options) are
 * manufacturer-specific.
 */
window.WR = window.WR || {};
(function (WR) {
  'use strict';
  const H = WR.calcHelpers;
  const esc = H.esc;
  const RAD = Math.PI / 180;
  const T = (id, title, cols, rows, o = {}) => Object.assign({ t: 'table', id, title, cols, rows }, o);
  const NOTE = html => ({ t: 'note', html });
  const L = (title, items, id) => ({ t: 'list', title, items, id });
  const C = name => ({ t: 'calc', name });
  const HTML = (id, title, html) => ({ t: 'html', id, title, html: `<h3>${title}</h3>${html}` });
  const num = (x, d = 3) => String(+(+x).toFixed(d));
  const inchFrac = mm => { // 12.7 -> 1/2″ (to the nearest 1/64)
    const n = Math.round(mm / 25.4 * 64); if (!n) return '0″';
    const w = Math.floor(n / 64); let r = n % 64, d = 64;
    while (r && r % 2 === 0) { r /= 2; d /= 2; }
    return (w ? w + (r ? '-' : '') : '') + (r ? `${r}/${d}` : '') + '″';
  };

  /* =====================================================================
   * INSERTS (ISO 1832)
   * ===================================================================== */
  // letter: [name, corner angle, typical use, interior angles, side lengths]
  const rh = a => [[a, 180 - a, a, 180 - a], [1, 1, 1, 1]];
  const pg = a => [[a, 180 - a, a, 180 - a], [1, 0.6, 1, 0.6]];
  const reg = n => [Array(n).fill((n - 2) * 180 / n), Array(n).fill(1)];
  const SHAPE = {
    A: ['Parallelogram', 85, 'Special purpose', pg(85)],
    B: ['Parallelogram', 82, 'Special purpose', pg(82)],
    C: ['Rhombic (diamond)', 80, 'General turning and facing: the all-rounder. Strong corner', rh(80)],
    D: ['Rhombic (diamond)', 55, 'Profiling and copying; reaches into undercuts', rh(55)],
    E: ['Rhombic (diamond)', 75, 'Special purpose', rh(75)],
    H: ['Hexagon', 120, 'Roughing (rare)', reg(6)],
    K: ['Parallelogram', 55, 'Profiling, some threading and grooving holders', pg(55)],
    L: ['Rectangle', 90, 'Special purpose', [[90, 90, 90, 90], [1, 0.55, 1, 0.55]]],
    M: ['Rhombic (diamond)', 86, 'Special purpose', rh(86)],
    O: ['Octagon', 135, 'Special purpose', reg(8)],
    P: ['Pentagon', 108, 'Roughing (rare)', reg(5)],
    R: ['Round', null, 'Heavy roughing, profiling, hard and heat-resistant alloys. Strongest edge', null],
    S: ['Square', 90, 'Roughing, chamfering and facing. Four strong corners', reg(4)],
    T: ['Triangle', 60, 'General turning; three edges per side but a weaker 60° corner', reg(3)],
    V: ['Rhombic (diamond)', 35, 'Fine profiling and copying. Sharpest, weakest corner', rh(35)],
    W: ['Trigon', 80, 'Turning and facing; three 80° corners per side, very economical', [[80, 160, 80, 160, 80, 160], [1, 1, 1, 1, 1, 1]]]
  };
  const CLEAR = { A: 3, B: 5, C: 7, D: 15, E: 20, F: 25, G: 30, N: 0, P: 11, O: null };
  // letter: [corner height m, thickness s, inscribed circle d] tolerances in mm, finish
  const TOL = {
    A: ['±0.005', '±0.025', '±0.025', 'Ground (precision)'],
    F: ['±0.005', '±0.025', '±0.013', 'Ground (precision)'],
    C: ['±0.013', '±0.025', '±0.025', 'Ground (precision)'],
    H: ['±0.013', '±0.025', '±0.013', 'Ground (precision)'],
    E: ['±0.025', '±0.025', '±0.025', 'Ground (precision)'],
    G: ['±0.025', '±0.13', '±0.025', 'Ground: common on positive inserts for finishing and non-ferrous work'],
    J: ['±0.005', '±0.025', '±0.05 to ±0.15', 'Tight corner height, pressed size'],
    K: ['±0.013', '±0.025', '±0.05 to ±0.15', 'Tight corner height, pressed size'],
    L: ['±0.025', '±0.025', '±0.05 to ±0.15', 'Tight corner height, pressed size'],
    M: ['±0.08 to ±0.20', '±0.13', '±0.05 to ±0.15', 'Pressed (sintered): the usual general-purpose class'],
    N: ['±0.08 to ±0.20', '±0.025', '±0.05 to ±0.15', 'Pressed, ground faces'],
    U: ['±0.13 to ±0.38', '±0.13', '±0.08 to ±0.25', 'Pressed, wide tolerance (heavy roughing)']
  };
  // letter: [fixing hole, chipbreaker, how it is clamped]
  const TYPE = {
    A: ['Cylindrical hole', 'None', 'Lever, pin or rigid clamp'],
    B: ['Hole, 70–90° countersink one side', 'None', 'Screw'],
    C: ['Hole, 70–90° countersink both sides', 'None', 'Screw'],
    F: ['No hole', 'Both sides', 'Top clamp'],
    G: ['Cylindrical hole', 'Both sides', 'Lever, pin or rigid clamp'],
    H: ['Hole, 70–90° countersink one side', 'One side', 'Screw'],
    J: ['Hole, 70–90° countersink both sides', 'Both sides', 'Screw'],
    M: ['Cylindrical hole', 'One side', 'Lever, pin or rigid clamp'],
    N: ['No hole', 'None', 'Top clamp'],
    Q: ['Hole, 40–60° countersink both sides', 'None', 'Screw'],
    R: ['No hole', 'One side', 'Top clamp'],
    T: ['Hole, 40–60° countersink one side', 'One side', 'Screw'],
    U: ['Hole, 40–60° countersink both sides', 'Both sides', 'Screw'],
    W: ['Hole, 40–60° countersink one side', 'None', 'Screw'],
    X: ['Special design', '—', 'See maker']
  };
  // Inscribed circle (IC, mm) for each size code, by shape
  const IC = {
    C: { '06': 6.35, '09': 9.525, '12': 12.7, '16': 15.875, '19': 19.05, '25': 25.4 },
    D: { '07': 6.35, '11': 9.525, '15': 12.7, '19': 15.875 },
    S: { '09': 9.525, '12': 12.7, '15': 15.875, '19': 19.05, '25': 25.4 },
    T: { '06': 3.97, '09': 5.56, '11': 6.35, '16': 9.525, '22': 12.7, '27': 15.875, '33': 19.05 },
    V: { '11': 6.35, '13': 7.94, '16': 9.525, '22': 12.7 },
    W: { '04': 6.35, '06': 9.525, '08': 12.7 },
    K: { '16': 9.525 }
  };
  const THICK = { '01': 1.59, T1: 1.98, '02': 2.38, T2: 2.78, '03': 3.18, T3: 3.97, '04': 4.76, '05': 5.56, '06': 6.35, '07': 7.94, '09': 9.52 };
  const EDGE = { F: 'Sharp edge', E: 'Rounded (honed) edge', T: 'Chamfered edge (negative land)', S: 'Chamfered and honed edge' };
  const HAND = { R: 'Right-hand', L: 'Left-hand', N: 'Neutral (cuts both ways)' };
  const GROUPS = [
    { sw: '#2f6fd6', t: 'P', m: 'Steel (unalloyed, alloy, ferritic and martensitic stainless, steel castings)' },
    { sw: '#e2b71f', t: 'M', m: 'Austenitic and duplex stainless steel' },
    { sw: '#d23c3c', t: 'K', m: 'Cast iron (grey, ductile, malleable)' },
    { sw: '#3f9b47', t: 'N', m: 'Non-ferrous: aluminium, copper, brass, plastics, composites' },
    { sw: '#d9822b', t: 'S', m: 'Heat-resistant superalloys (nickel, cobalt) and titanium' },
    { sw: '#9aa0a6', t: 'H', m: 'Hardened steel (about 45–65 HRC) and chilled cast iron' }
  ];

  function shapeSVG(k) {
    const s = SHAPE[k];
    if (!s[3]) return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="38" class="ins"/><circle cx="50" cy="50" r="9" class="hole"/></svg>`;
    const [ints, sides] = s[3];
    let x = 0, y = 0, h = 0; const pts = [];
    ints.forEach((a, i) => { x += sides[i] * Math.cos(h * RAD); y += sides[i] * Math.sin(h * RAD); pts.push([x, y, a]); h += 180 - a; });
    const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const w = Math.max(...xs) - Math.min(...xs), ht = Math.max(...ys) - Math.min(...ys), sc = 78 / Math.max(w, ht);
    const ox = 50 - (Math.max(...xs) + Math.min(...xs)) / 2 * sc, oy = 50 - (Math.max(...ys) + Math.min(...ys)) / 2 * sc;
    const P = pts.map(([px, py]) => [px * sc + ox, py * sc + oy]);
    const sharp = pts.reduce((b, p, i) => (p[2] < pts[b][2] ? i : b), 0);
    return `<svg viewBox="0 0 100 100" aria-hidden="true"><polygon class="ins" points="${P.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}"/>` +
      `<circle cx="50" cy="50" r="7" class="hole"/><circle cx="${P[sharp][0].toFixed(1)}" cy="${P[sharp][1].toFixed(1)}" r="4.5" class="corner"/></svg>`;
  }

  /* ---------- decoding ---------- */
  const part = (n, code, title, href, meaning, short, bad) => ({ n, code, title, href, meaning, short, bad: !!bad });
  const notStd = 'Not a standard ISO letter for this position';
  const clean = raw => String(raw).toUpperCase().replace(/[‐-―]/g, '-').replace(/\s+/g, '').replace(/-+/g, '-');

  function head4(s) { // positions 1–4, shared by metric and inch codes
    const [a, b, c, d] = s;
    const out = [];
    if (a) { const v = SHAPE[a]; out.push(part(1, a, 'Shape', 'ins-shape', v ? `${v[0]}${v[1] ? `, ${v[1]}° corner` : ''}. ${v[2]}.` : notStd, v ? `${v[1] ? v[1] + '° ' : ''}${v[0].toLowerCase()}` : null, !v)); }
    if (b) {
      const v = CLEAR[b];
      out.push(part(2, b, 'Clearance', 'ins-clear', !(b in CLEAR) ? notStd : v === null ? 'Special clearance angle: see the maker’s data.'
        : v === 0 ? '0° clearance: a negative insert. It sits flat in a holder tilted to give clearance, and can usually be flipped to use both sides.'
          : `${v}° clearance: a positive insert. Single-sided, with lower cutting forces; good for small machines, slender parts and boring.`,
      !(b in CLEAR) ? null : v === 0 ? 'negative (0° clearance)' : v === null ? 'special clearance' : `positive (${v}° clearance)`, !(b in CLEAR)));
    }
    if (c) { const v = TOL[c]; out.push(part(3, c, 'Tolerance', 'ins-tol', v ? `${v[3]}. Corner height ${v[0]} mm, thickness ${v[1]} mm, inscribed circle ${v[2]} mm.` : notStd, v ? `tolerance class ${c} (${v[3].split(/[:(]/)[0].trim().toLowerCase()})` : null, !v)); }
    if (d) { const v = TYPE[d]; out.push(part(4, d, 'Type', 'ins-type', v ? `${v[0]}; chipbreaker: ${v[1].toLowerCase()}. Held by: ${v[2].toLowerCase()}.` : notStd, v ? `${v[0].toLowerCase()}, chipbreaker ${v[1] === 'None' ? 'none' : 'on ' + v[1].toLowerCase()}` : null, !v)); }
    return out;
  }

  function decodeInsert(raw) {
    const s = clean(raw);
    if (!s) return null;
    let m = s.match(/^([A-Z])([A-Z])([A-Z])([A-Z])(\d{2})(\d{2}|T\d)(\d{2}|M0)?([FEST])?([RLN])?(?:-?([A-Z0-9]+))?$/);
    if (m) {
      const [, sh, , , , size, th, rad, edge, hand, opt] = m;
      const parts = head4(s.slice(0, 4));
      const ic = sh === 'R' ? +size : IC[sh] && IC[sh][size];
      parts.push(part(5, size, 'Size', 'ins-size', sh === 'R'
        ? `${+size} mm diameter.` : ic ? `${+size} mm cutting edge length, ${num(ic)} mm (${inchFrac(ic)}) inscribed circle.` : `About ${+size} mm cutting edge length.`,
      sh === 'R' ? `${+size} mm diameter` : ic ? `${num(ic)} mm (${inchFrac(ic)}) IC` : `${+size} mm edge`));
      const t = THICK[th];
      parts.push(part(6, th, 'Thickness', 'ins-thick', t ? `${t} mm (${inchFrac(t)}) thick.` : 'Not a standard thickness code', t ? `${t} mm thick` : null, !t));
      if (rad) {
        const r = rad === 'M0' ? null : +rad / 10;
        parts.push(part(7, rad, 'Corner radius', 'ins-radius', rad === 'M0' ? 'Round insert, metric size (no corner radius).' : r === 0 ? 'Sharp corner (no radius).'
          : `${num(r)} mm corner (nose) radius. ${r <= 0.4 ? 'Small radius: less vibration, good for finishing and slender parts.' : r >= 1.2 ? 'Large radius: strong edge for heavy roughing.' : 'General-purpose radius.'}`,
        rad === 'M0' ? null : r === 0 ? 'sharp corner' : `${num(r)} mm corner radius`));
      }
      if (edge) parts.push(part(8, edge, 'Edge', 'ins-edge', EDGE[edge] + '.', EDGE[edge].toLowerCase()));
      if (hand) parts.push(part(9, hand, 'Hand', 'ins-hand', HAND[hand] + '.', HAND[hand].toLowerCase().replace(/ \(.*/, '')));
      if (opt) parts.push(part(10, opt, 'Maker’s code', 'ins-maker', optText(opt), null));
      const geo = { sh, cl: s[1], ty: s[3], size, ic: ic || null, t: t || null, r: rad ? (rad === 'M0' ? 0 : +rad / 10) : null, hand };
      return { parts, system: 'metric', geo, equiv: metricToInch(sh, size, th, rad, s.slice(0, 4)), ok: !parts.some(p => p.bad) };
    }
    m = s.match(/^([A-Z])([A-Z])([A-Z])([A-Z])(\d)(\d(?:\.5)?)(0\.5|\d)(?:-?([A-Z0-9]+))?$/);
    if (m) {
      const [, sh, , , , icn, tn, rn, opt] = m;
      const parts = head4(s.slice(0, 4));
      const ic = icn / 8 * 25.4, t = tn / 16 * 25.4, r = rn / 64 * 25.4;
      parts.push(part(5, icn, 'Size (inch)', 'ins-inch', `${icn} eighths of an inch: ${inchFrac(ic)} (${num(ic)} mm) inscribed circle.`, `${inchFrac(ic)} IC`));
      parts.push(part(6, tn, 'Thickness (inch)', 'ins-inch', `${tn} sixteenths of an inch: ${inchFrac(t)} (${num(t, 2)} mm) thick.`, `${inchFrac(t)} thick`));
      parts.push(part(7, rn, 'Corner radius (inch)', 'ins-inch', +rn === 0 ? 'Sharp corner.' : `${rn} sixty-fourths of an inch: ${inchFrac(r)} (about ${num(r, 1)} mm) corner radius.`, +rn === 0 ? 'sharp corner' : `${inchFrac(r)} corner radius`));
      if (opt) parts.push(part(10, opt, 'Maker’s code', 'ins-maker', optText(opt), null));
      const geo = { sh, cl: s[1], ty: s[3], ic, t, r };
      return { parts, system: 'inch', geo, equiv: inchToMetric(sh, ic, t, r, s.slice(0, 4)), ok: !parts.some(p => p.bad) };
    }
    // Not complete yet: decode the letters typed so far
    const lead = (s.match(/^[A-Z]{1,4}/) || [''])[0];
    return { parts: head4(lead), partial: true, ok: false, geo: { sh: lead[0], cl: lead[1], ty: lead[3] } };
  }
  function optText(opt) {
    const g = GROUPS.find(x => x.t === opt[0]);
    return `Chipbreaker or edge option chosen by the maker. Not standardised: check that maker’s catalogue.${g ? ` Many makers start with the ISO material group (${g.t} = ${g.m.split(' (')[0].split(':')[0].toLowerCase()}) and use F, M and R for finishing, medium and roughing, but letters differ between makers.` : ''}`;
  }
  const half = x => { const v = Math.round(x * 2) / 2; return Number.isInteger(v) ? String(v) : v.toFixed(1); };
  function metricToInch(sh, size, th, rad, letters) {
    const ic = IC[sh] && IC[sh][size], t = THICK[th];
    if (!ic || !t || !rad || rad === 'M0') return null;
    const icn = ic / 3.175;
    if (Math.abs(icn - Math.round(icn)) > 0.05) return null;
    return `${letters} ${Math.round(icn)}${half(t / 1.5875)}${half(+rad / 10 / 0.396875)}`;
  }
  function inchToMetric(sh, ic, t, r, letters) {
    const map = IC[sh]; if (!map) return null;
    const size = Object.keys(map).find(k => Math.abs(map[k] - ic) < 0.06);
    const th = Object.keys(THICK).find(k => Math.abs(THICK[k] - t) < 0.12);
    if (!size || !th) return null;
    return `${letters} ${size}${th}${String(Math.round(r * 10)).padStart(2, '0')}`;
  }
  function insertSummary(r) {
    const s = r.parts.filter(p => p.short).map(p => p.short);
    if (!s.length) return '';
    return s[0][0].toUpperCase() + s[0].slice(1) + ' insert' + (s.length > 1 ? ': ' + s.slice(1).join(', ') : '') + '.';
  }

  /* =====================================================================
   * HOLDERS (ISO 5608 external, ISO 6261 boring bars)
   * ===================================================================== */
  const CLAMP = {
    C: ['Top clamp', 'A clamp presses down on the top of an insert with no hole', 'No-hole inserts (N, R, F types), ceramics'],
    D: ['Rigid clamp', 'A clamp pushes down and back while a pin in the hole locates the insert. Very secure', 'Negative inserts with a cylindrical hole (M, G types)'],
    M: ['Top and hole clamp', 'A pin through the hole plus a top clamp', 'Negative inserts with a cylindrical hole (M, G types)'],
    P: ['Lever (pin) clamp', 'A lever pulls the insert back into the pocket through its hole; leaves the top face clear for chips', 'Negative inserts with a cylindrical hole (M, G types)'],
    S: ['Screw clamp', 'A screw through a countersunk hole. Compact, nothing above the insert', 'Positive inserts with a countersunk hole (T, W types)']
  };
  // letter: [approach (entering) angle κr, shank, typical use]
  const STYLE = {
    A: [90, 'Straight', 'Turning to a shoulder'], B: [75, 'Straight', 'Turning, roughing'], C: [90, 'Straight', 'Facing (end cutting)'],
    D: [45, 'Straight', 'Turning and chamfering'], E: [60, 'Straight', 'Turning'], F: [90, 'Offset', 'Facing (end cutting)'],
    G: [90, 'Offset', 'Turning to a shoulder'], H: [107.5, 'Offset', 'Back profiling'], J: [93, 'Offset', 'Profiling and turning to a shoulder'],
    K: [75, 'Offset', 'Facing (end cutting)'], L: [95, 'Offset', 'Turning and facing with the same tool'], M: [50, 'Straight', 'Profiling'],
    N: [62.5, 'Straight', 'Profiling, plunging and turning'], P: [117.5, 'Offset', 'Back profiling'], R: [75, 'Offset', 'Turning, roughing'],
    S: [45, 'Offset', 'Turning, facing and chamfering'], T: [60, 'Offset', 'Turning'], U: [93, 'Offset', 'Facing and profiling (end cutting)'],
    V: [72.5, 'Straight', 'Profiling in both directions (usually neutral)'], W: [60, 'Offset', 'Facing (end cutting)'], Y: [85, 'Offset', 'Facing (end cutting)']
  };
  const LEN = { A: 32, B: 40, C: 50, D: 60, E: 70, F: 80, G: 90, H: 100, J: 110, K: 125, L: 140, M: 150, N: 160, P: 170, Q: 180, R: 200, S: 250, T: 300, U: 350, V: 400, W: 450, Y: 500, X: null };
  const BAR = { S: 'Steel', A: 'Steel, through-coolant', C: 'Carbide shank (stiffer: less vibration)', E: 'Carbide shank, through-coolant' };
  const ANSI_LEN = { A: 4, B: 4.5, C: 5, D: 6, E: 7, F: 8 };
  const insType = c => ({ C: 'N', D: 'G', M: 'G', P: 'G', S: 'T' }[c] || '?');

  function holderTail(s, off, base = 1) { // clamping … hand, read from index off, numbered from base
    const [c, sh, st, cl, hd] = s.slice(off, off + 5);
    const out = [];
    if (c) { const v = CLAMP[c]; out.push(part(base + 0, c, 'Clamping', 'hol-clamp', v ? `${v[0]}: ${v[1]}. Takes: ${v[2]}.` : notStd, v ? v[0].toLowerCase() : null, !v)); }
    if (sh) { const v = SHAPE[sh]; out.push(part(base + 1, sh, 'Insert shape', 'ins-shape', v ? `${v[0]}${v[1] ? `, ${v[1]}°` : ''} insert (same letter as position 1 of the insert code).` : notStd, v ? `for ${v[1] ? v[1] + '° ' : ''}${v[0].toLowerCase()} inserts` : null, !v)); }
    if (st) { const v = STYLE[st]; out.push(part(base + 2, st, 'Style', 'hol-style', v ? `${num(v[0], 1)}° approach (entering) angle, ${v[1].toLowerCase()} head. ${v[2]}.` : notStd, v ? `${num(v[0], 1)}° approach angle (style ${st})` : null, !v)); }
    if (cl) { const v = CLEAR[cl]; out.push(part(base + 3, cl, 'Insert clearance', 'hol-clear', !(cl in CLEAR) ? notStd : v === 0 ? 'Takes negative (0° clearance) inserts. The pocket is tilted to give the clearance.' : `Takes positive inserts with ${v ?? 'special'}° clearance.`, !(cl in CLEAR) ? null : v === 0 ? 'negative inserts' : `${v}° positive inserts`, !(cl in CLEAR))); }
    if (hd) { const v = HAND[hd]; out.push(part(base + 4, hd, 'Hand', 'hol-hand', v ? { R: 'Right-hand: cuts from right to left, towards the chuck, on a conventional lathe.', L: 'Left-hand: cuts from left to right, away from the chuck.', N: 'Neutral: cuts in both directions.' }[hd] : notStd, v ? v.toLowerCase().replace(/ \(.*/, '') : null, !v)); }
    return out;
  }

  function decodeHolder(raw) {
    const s = clean(raw);
    if (!s) return null;
    let m = s.match(/^([CDMPS])([A-Z])([A-Z])([A-Z])([RLN])(\d{2})(\d{2})([A-Z])(\d{2})(?:-?([A-Z0-9]+))?$/);
    if (m) {
      const [, c, sh, , cl, , hh, bb, len, edge, opt] = m;
      const parts = holderTail(s, 0);
      parts.push(part(6, hh, 'Shank height', 'hol-shank', `${+hh} mm shank height. On a qualified holder the cutting corner is at this height.`, null));
      parts.push(part(7, bb, 'Shank width', 'hol-shank', `${+bb} mm shank width.`, `${+hh} × ${+bb} mm shank`));
      parts.push(part(8, len, 'Tool length', 'hol-length', LEN[len] ? `${LEN[len]} mm overall length.` : len === 'X' ? 'Special length.' : notStd, LEN[len] ? `${LEN[len]} mm long` : null, !(len in LEN)));
      parts.push(part(9, edge, 'Insert size', 'hol-edge', `Takes inserts with size code ${edge} (${+edge} mm cutting edge).`, `size ${edge} inserts`));
      if (opt) parts.push(part(10, opt, 'Maker’s option', 'hol-maker', 'Maker-specific option, such as high-pressure coolant or a special pocket. Check the catalogue.', null));
      const geo = { kind: 'turn', clamp: c, sh, st: s[2], cl, hand: s[4], H: +hh, B: +bb, edge };
      return { parts, system: 'ISO', geo, insert: `${sh}${cl}M${insType(c)} ${edge}…`, ok: !parts.some(p => p.bad) };
    }
    m = s.match(/^([SACE])(\d{2})([A-Z])-?([CDMPS])([A-Z])([A-Z])([A-Z])([RLN])(\d{2})(?:-?([A-Z0-9]+))?$/);
    if (m) {
      const [, bar, dia, len, c, sh, , cl, , edge, opt] = m; // eslint-disable-line no-unused-vars
      const parts = [
        part(1, bar, 'Bar type', 'hol-bore', BAR[bar] + ' boring bar.', BAR[bar].toLowerCase().replace(/ \(.*/, '') + ' boring bar'),
        part(2, dia, 'Bar diameter', 'hol-bore', `${+dia} mm shank diameter. The smallest bore it fits is larger: check the maker’s data.`, `${+dia} mm diameter`),
        part(3, len, 'Bar length', 'hol-length', LEN[len] ? `${LEN[len]} mm overall length.` : notStd, LEN[len] ? `${LEN[len]} mm long` : null, !LEN[len])
      ];
      parts.push(...holderTail(s, s[4] === '-' ? 5 : 4, 4));
      parts.push(part(9, edge, 'Insert size', 'hol-edge', `Takes inserts with size code ${edge}.`, `size ${edge} inserts`));
      if (opt) parts.push(part(10, opt, 'Maker’s option', 'hol-maker', 'Maker-specific option. Check the catalogue.', null));
      const o = s[4] === '-' ? 5 : 4;
      const geo = { kind: 'bore', clamp: c, sh, st: s[o + 2], cl, hand: s[o + 4], D: +dia, edge };
      return { parts, system: 'boring', geo, insert: `${sh}${cl}M${insType(c)} ${edge}…`, ok: !parts.some(p => p.bad) };
    }
    m = s.match(/^([CDMPS])([A-Z])([A-Z])([A-Z])([RLN])(\d{2})(\d)([A-F])(?:-?([A-Z0-9]+))?$/);
    if (m) { // ANSI inch: shank in 1/16″, insert IC in 1/8″, length letter
      const [, c, sh, , cl, , q, icn, len] = m;
      const parts = holderTail(s, 0);
      const sq = +q / 16;
      parts.push(part(6, q, 'Shank size (inch)', 'hol-inch', `${q} sixteenths: ${inchFrac(sq * 25.4)} square shank (${num(sq * 25.4, 1)} mm).`, `${inchFrac(sq * 25.4)} square shank`));
      parts.push(part(7, icn, 'Insert IC (inch)', 'hol-inch', `${icn} eighths: takes ${inchFrac(icn / 8 * 25.4)} IC inserts.`, `${inchFrac(icn / 8 * 25.4)} IC inserts`));
      parts.push(part(8, len, 'Tool length (inch)', 'hol-inch', `${ANSI_LEN[len]}″ overall length.`, `${ANSI_LEN[len]}″ long`));
      const geo = { kind: 'turn', clamp: c, sh, st: s[2], cl, hand: s[4], H: sq * 25.4, B: sq * 25.4, ic: icn / 8 * 25.4 };
      return { parts, system: 'inch', geo, insert: `${sh}${cl}M${insType(c)} ${icn}…`, ok: !parts.some(p => p.bad) };
    }
    const lead = (s.match(/^[A-Z]{1,5}/) || [''])[0];
    if (/^[SACE]\d/.test(s)) return { parts: [], partial: true, ok: false, bore: true, geo: { kind: 'bore', D: +(s.match(/^[SACE](\d{2})/) || [0, 20])[1] } };
    return { parts: holderTail(lead, 0), partial: true, ok: false, geo: { kind: 'turn', clamp: lead[0], sh: lead[1], st: lead[2], cl: lead[3], hand: lead[4] } };
  }
  function holderSummary(r) {
    const s = r.parts.filter(p => p.short).map(p => p.short);
    if (!s.length) return '';
    const txt = s.join(', ');
    return r.system === 'boring' ? txt[0].toUpperCase() + txt.slice(1) + '.' : `Holder with ${txt}.`;
  }

  /* ---------- decoder output ---------- */
  function renderDecoded(r, summary, extra) {
    if (!r) return H.hint('Type a code, or pick an example.');
    const strip = `<div class="strip">${r.parts.map((p, i) => `<a class="cell${p.bad ? ' bad' : ''}" style="--i:${i}" href="#${p.href}" title="${esc(p.title)}"><b>${esc(p.code)}</b><span>${p.n}</span><small>${esc(p.title)}</small></a>`).join('')}</div>`;
    const rows = r.parts.map(p => `<tr><td data-l="Position"><a href="#${p.href}">${p.n} · ${esc(p.title)}</a></td><td data-l="Code" class="n">${esc(p.code)}</td><td data-l="Meaning">${esc(p.meaning)}</td></tr>`).join('');
    let h = (r.parts.length ? strip : '') + (summary ? `<p class="sum">${esc(summary)}</p>` : '') + extra;
    if (r.parts.length) h += `<div class="tw"><table class="stack"><thead><tr><th>Position</th><th>Code</th><th>Meaning</th></tr></thead><tbody>${rows}</tbody></table></div>`;
    if (r.parts.some(p => p.bad)) h += H.hint('Highlighted positions are not standard letters. Check the code, or it may be a maker’s own designation.');
    h += H.hint('Tap a position to see its full reference table.');
    return h;
  }
  const exampleChips = list => `<p class="try">Examples: ${list.map(c => `<button type="button" class="chip" data-code="${esc(c)}">${esc(c)}</button>`).join('')}</p>`;
  const codeInput = (label, value, ph) => `<div class="fields"><label class="f wide"><span>${label}</span><input name="code" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(value)}" placeholder="${esc(ph)}"></label></div>`;
  function wireDecoder(root, render) {
    // Cells settle in when they change; ones that read the same as before stay still, so typing is calm
    let before = [];
    const run = () => {
      render();
      const cells = [...root.querySelectorAll('.strip .cell')], now = cells.map(c => c.textContent);
      cells.forEach((c, i) => { if (before[i] === now[i]) c.classList.add('still'); });
      before = now;
    };
    root.addEventListener('click', e => {
      const b = e.target.closest('[data-code]');
      if (b) { H.get(root, 'code').value = b.dataset.code; run(); }
    });
    // 'input' only: re-rendering on 'change' (fired on blur) would replace a link the user is tapping
    root.addEventListener('input', run);
    run();
  }

  const INS_EX = ['CNMG 120408-PM', 'DCMT 11T304-MF', 'TNMG 160404', 'VBMT 160404', 'WNMG 080408', 'SNMG 120412', 'CCGT 09T302-AL', 'RCMT 10T3M0', 'CNMG 432'];
  const HOL_EX = ['MCLNR 2525M12', 'PCLNR 2020K12', 'DDJNR 2525M15', 'SVJBR 2020K16', 'SCLCR 1616H09', 'MWLNL 2525M08', 'PSSNR 2525M12', 'SVVCN 2020K16', 'S20S-SCLCR09', 'MCLNR 164D'];


  /* ---------- 3D models and "fits" cards ---------- */
  const V3 = WR.view3d;
  const shapeOf = sh => (SHAPE[sh] && SHAPE[sh][3]) || (sh === 'R' ? null : SHAPE.C[3]);
  // Common thickness for an insert of this IC (mm): [code, mm]
  function stdThick(ic, negative) {
    const k = negative ? (ic < 7 ? '03' : ic < 13 ? '04' : ic < 20 ? '06' : '09') : (ic < 5 ? '01' : ic < 7 ? '02' : ic < 10 ? 'T3' : '04');
    return [k, THICK[k]];
  }
  const holeOf = ty => { const v = TYPE[ty]; return !v ? 1 : /^No hole/.test(v[0]) ? 0 : /countersink/.test(v[0]) ? 2 : 1; };
  const chipOf = ty => { const v = TYPE[ty]; return !v ? 1 : v[1] === 'Both sides' ? 2 : v[1] === 'One side' ? 1 : 0; };
  const clrOf = cl => (cl in CLEAR ? (CLEAR[cl] ?? 7) : 0);
  // Full insert geometry from a (possibly partial) decode, with sensible defaults
  function insGeom(g) {
    const sh = SHAPE[g.sh] ? g.sh : 'C', a = shapeOf(sh);
    let ic = g.ic;
    if (!ic && g.size && IC[sh] && IC[sh][g.size]) ic = IC[sh][g.size];
    if (!ic && g.size) ic = sh === 'R' ? +g.size : V3.icFromEdge(a && a[0], a && a[1], +g.size);
    ic = ic || 12.7;
    const neg = clrOf(g.cl) === 0;
    return { sh, angles: a && a[0], sides: a && a[1], ic, t: g.t || stdThick(ic, neg)[1], r: g.r ?? 0.8, clr: clrOf(g.cl),
      hole: g.ty ? holeOf(g.ty) : 1, chip: g.ty ? chipOf(g.ty) : 2 };
  }
  const mm = x => num(x, 2) + ' mm';

  // Holders an insert typically fits: [style list, boring style]
  const FITS = { C: [['L', 'B'], 'L'], D: [['J', 'N'], 'U'], S: [['S', 'R', 'D'], 'K'], T: [['G', 'J', 'F'], 'F'], V: [['J', 'V'], 'U'], W: [['L'], 'L'], R: [['D'], null] };
  const NEUTRAL = { N: 1, V: 1, D: 1 };
  const card = (calc, code, line, small) => `<button type="button" class="fit" data-load="${calc}" data-code="${esc(code)}"><b class="mono">${esc(code)}</b><span>${esc(line)}</span>${small ? `<small>${esc(small)}</small>` : ''}</button>`;
  function holderCards(r) {
    if (!r || r.partial) return '';
    let g = r.geo;
    if (r.system === 'inch') { if (!r.equiv) return ''; g = decodeInsert(r.equiv).geo; }
    const fit = FITS[g.sh], how = TYPE[g.ty] && TYPE[g.ty][2];
    if (!fit || !how || how === 'See maker' || !(g.cl in CLEAR)) return `<div class="fits"><h4>Holders it fits</h4>${H.hint('No common standard holders for this shape and type: check the maker’s catalogue.')}</div>`;
    const ic = insGeom(g).ic, clamps = how === 'Screw' ? ['S'] : how === 'Top clamp' ? ['C'] : ['P', 'D', 'M'];
    const shank = ic < 7 ? '1616H' : ic < 10 ? '2020K' : '2525M';
    const codes = [];
    fit[0].forEach((st, i) => codes.push(`${clamps[0]}${g.sh}${st}${g.cl}${NEUTRAL[st] ? 'N' : 'R'} ${shank}${g.size}`));
    if (clamps[1]) codes.splice(1, 0, `${clamps[1]}${g.sh}${fit[0][0]}${g.cl}R ${shank}${g.size}`);
    if (fit[1] && how !== 'Top clamp') {
      const [d, l] = ic < 7 ? ['12', 'M'] : ic < 8.5 ? ['16', 'R'] : ic < 10 ? ['20', 'S'] : ic < 13 ? ['25', 'T'] : ['32', 'U'];
      codes.push(`S${d}${l}-${how === 'Screw' ? 'S' : 'P'}${g.sh}${fit[1]}${g.cl}R${g.size}`);
    }
    const cards = codes.map(c => {
      const h = decodeHolder(c); if (!h || !h.ok) return '';
      const st = h.geo.st, v = STYLE[st];
      const line = `${CLAMP[h.geo.clamp][0]} · ${num(v[0], 1)}° approach · ${v[2].toLowerCase()}`;
      return card('holdercode', c, line, h.system === 'boring' ? `Boring bar, ${h.geo.D} mm diameter. Min. bore is larger: check the maker’s data.` : `${h.geo.H} × ${h.geo.B} mm shank${NEUTRAL[st] ? ', neutral' : ', right-hand (L for left-hand)'}`);
    }).join('');
    return `<div class="fits"><h4>Holders it typically fits</h4><div class="fitgrid">${cards}</div>${H.hint('Typical matches, not a complete list. Shank size is your choice; check the maker’s catalogue for the exact pocket, shim and screw.')}</div>`;
  }
  function insertCards(r) {
    if (!r || r.partial) return '';
    const g = r.geo;
    if (!SHAPE[g.sh] || !(g.cl in CLEAR) || !CLAMP[g.clamp]) return '';
    let size = g.edge;
    if (!size && g.ic) { const map = IC[g.sh] || {}; size = Object.keys(map).find(k => Math.abs(map[k] - g.ic) < 0.06); }
    if (!size) return '';
    const ic = insGeom({ sh: g.sh, size }).ic, neg = clrOf(g.cl) === 0, [tk] = stdThick(ic, neg);
    const round = g.sh === 'R', R = x => (round ? 'M0' : x);
    const types = g.clamp === 'S' ? [['M', 'T', '04', 'General turning'], ['M', 'T', '08', 'General and light roughing'], ['G', 'T', '02', 'Ground and sharp: aluminium and finishing']]
      : g.clamp === 'C' ? [['M', 'N', '08', 'Plain top-clamped insert'], ['G', 'N', '12', 'Ground, e.g. ceramic grades']]
        : [['M', 'G', '04', 'Finishing'], ['M', 'G', '08', 'General turning: the most common'], ['M', 'M', '12', 'Roughing (chipbreaker one side)']];
    const seen = new Set();
    const cards = types.map(([tol, ty, rad, use]) => {
      const c = `${g.sh}${g.cl}${tol}${ty} ${size}${tk}${R(rad)}`;
      if (seen.has(c)) return ''; seen.add(c);
      const d = decodeInsert(c); if (!d || !d.ok) return '';
      return card('insertcode', c, round ? 'Round insert' : `${+rad / 10} mm corner radius · ${use}`, insertSummary(d));
    }).join('');
    return `<div class="fits"><h4>Inserts it typically takes</h4><div class="fitgrid">${cards}</div>${H.hint('Add the maker’s chipbreaker code and pick a grade for your material (P, M, K, N, S or H). Any insert with the same first, second and size positions should fit.')}</div>`;
  }
  // Show the 3D model (created when first needed)
  function model(root, sel, build, opts) {
    const host = root.querySelector(sel);
    if (!host || !V3) return;
    try {
      const v = host._v || (host._v = V3.viewer(host, opts));
      const [m, cap] = build(); v.set(m, cap, cap);
      host.hidden = false;
    } catch (e) { console.error(e); host.hidden = true; }
  }
  // Fits cards open the other decoder with that code
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-load]'); if (!b) return;
    const root = document.querySelector(`[data-calc="${b.dataset.load}"]`); if (!root) return;
    const inp = H.get(root, 'code'); inp.value = b.dataset.code; inp.dispatchEvent(new Event('input', { bubbles: true }));
    location.hash = 'calc-' + b.dataset.load;
  });
  const modelHTML = '<div class="v3d-host" hidden></div><div class="fits-host"></div>';

  WR.calcs.insertcode = {
    title: 'Insert code decoder',
    html: codeInput('Insert code (metric or inch)', 'CNMG 120408-PM', 'e.g. CNMG 120408-PM') + exampleChips(INS_EX) + H.out + modelHTML,
    init(root) {
      const render = () => {
        const r = decodeInsert(H.get(root, 'code').value);
        let extra = '';
        if (r && r.partial) extra = H.hint(r.parts.length < 4 ? 'Positions 1–4 are letters: shape, clearance, tolerance and type.' : 'Next come numbers: size, thickness and corner radius, e.g. 120408 (metric) or 432 (inch).');
        else if (r && r.equiv) extra = `<div><span>${r.system === 'metric' ? 'Inch (ANSI) equivalent' : 'Metric (ISO) equivalent'}</span><b>${esc(r.equiv)}</b></div>`;
        if (r && !r.partial && SHAPE[r.parts[0].code] && TYPE[r.parts[3].code]) {
          const t = TYPE[r.parts[3].code][2];
          extra += `<div><span>Fits holders with</span><b>${t === 'Screw' ? 'S (screw) clamping' : t === 'Top clamp' ? 'C (top) clamping' : t === 'See maker' ? 'see maker' : 'P, M or D clamping'}, shape ${esc(r.parts[0].code)}, clearance ${esc(r.parts[1].code)}</b></div>`;
        }
        H.show(root, renderDecoded(r, r && !r.partial ? insertSummary(r) : '', extra));
        model(root, '.v3d-host', () => {
          const g = insGeom(r ? r.geo : {});
          const cap = (r && !r.partial ? '' : 'Preview, finish the code for exact sizes. ') +
            `${SHAPE[g.sh][0]} insert, ${mm(g.ic)} IC, ${mm(g.t)} thick, ${g.sh === 'R' ? 'round' : g.r ? mm(g.r) + ' corner radius' : 'sharp corner'}, ${g.clr ? g.clr + '° clearance' : 'negative (0°)'}. Drawn to scale; the cutting edge is outlined.`;
          return [V3.insertMesh(g).m, cap];
        });
        root.querySelector('.fits-host').innerHTML = holderCards(r);
      };
      wireDecoder(root, render);
    }
  };
  WR.calcs.holdercode = {
    title: 'Tool holder code decoder',
    html: codeInput('Holder or boring bar code', 'MCLNR 2525M12', 'e.g. MCLNR 2525M12 or S20S-SCLCR09') + exampleChips(HOL_EX) + H.out + modelHTML,
    init(root) {
      const render = () => {
        const r = decodeHolder(H.get(root, 'code').value);
        let extra = '';
        if (r && r.partial) extra = H.hint(r.bore ? 'Boring bar: bar type, diameter and length letter, then the holder letters, e.g. S20S-SCLCR09.' : r.parts.length < 5 ? 'Positions 1–5 are letters: clamping, insert shape, style, insert clearance and hand.' : 'Next: shank height and width, a length letter and the insert size, e.g. 2525M12.');
        else if (r) extra = `<div><span>Takes inserts like</span><b>${esc(r.insert)}</b></div>`;
        H.show(root, renderDecoded(r, r && !r.partial ? holderSummary(r) : '', extra));
        model(root, '.v3d-host', () => {
          const g = (r && r.geo) || { kind: 'turn' }, clamp = CLAMP[g.clamp] ? g.clamp : 'P', sh = SHAPE[g.sh] ? g.sh : 'C';
          const cl = g.cl in CLEAR ? g.cl : (clamp === 'S' ? 'C' : 'N');
          const ins = insGeom({ sh, cl, size: g.edge, ic: g.ic, ty: insType(clamp) === '?' ? 'G' : insType(clamp), r: 0.8 });
          const kr = STYLE[g.st] ? STYLE[g.st][0] : 95, hand = HAND[g.hand] ? g.hand : 'R';
          const h = { kind: g.kind, clamp, kr, hand, H: g.H || 25, B: g.B || 25, D: g.D || 20, ins };
          const body = g.kind === 'bore' ? `${h.D} mm boring bar` : `${num(h.H, 1)} × ${num(h.B, 1)} mm holder`;
          const cap = (r && !r.partial ? '' : 'Preview, finish the code for exact sizes. ') +
            `${body}, ${CLAMP[clamp][0].toLowerCase()}, ${num(kr, 1)}° approach, ${HAND[hand].toLowerCase().replace(/ \(.*/, '')}, with a ${mm(ins.ic)} IC ${SHAPE[sh][0].toLowerCase()} insert. Shank shortened; pocket and clamp simplified.`;
          return [V3.holderMesh(h), cap];
        }, { view: [2.45, 0.6], fit: 1.1 });
        root.querySelector('.fits-host').innerHTML = insertCards(r);
      };
      wireDecoder(root, render);
    }
  };

  /* ---------- approach-angle drawings ---------- */
  function styleSVG(k) {
    const a = STYLE[k][0] * RAD, nx = 56, ny = 58, L = 44;
    const dx = -Math.cos(a), dy = -Math.sin(a);
    const ex = nx + L * dx, ey = ny + L * dy, r = 15;
    return `<svg viewBox="0 0 100 86" aria-hidden="true">
      <path d="M4 ${ny} H96" class="wp"/><path d="M4 ${ny - 34} H96" class="wp"/>
      <path d="M${nx} ${ny} L${ex.toFixed(1)} ${ey.toFixed(1)}" class="edge"/>
      <path d="M${(nx - r).toFixed(1)} ${ny} A${r} ${r} 0 0 1 ${(nx + r * dx).toFixed(1)} ${(ny + r * dy).toFixed(1)}" class="arc"/>
      <circle cx="${nx}" cy="${ny}" r="3" class="corner"/>
      <path d="M40 76 H12 M18 72 L12 76 L18 80" class="feed"/></svg>`;
  }

  /* =====================================================================
   * SECTIONS
   * ===================================================================== */
  const insEx = INS_EX.map(c => { const r = decodeInsert(c); return [c, insertSummary(r), r.equiv || '—']; });
  const holEx = HOL_EX.map(c => { const r = decodeHolder(c); return [c, holderSummary(r), r.insert]; });
  const sizeICs = [3.97, 5.56, 6.35, 7.94, 9.525, 12.7, 15.875, 19.05, 25.4];
  const sizeFor = (sh, ic) => { const k = Object.keys(IC[sh]).find(x => IC[sh][x] === ic); return k || '—'; };

  WR.sections.push(
    {
      id: 'inserts', title: 'Carbide insert codes',
      keywords: 'insert inserts iso 1832 ansi carbide turning designation identification code cnmg dnmg tnmg vbmt wnmg ccmt dcmt ccgt rcmt snmg shape clearance tolerance chipbreaker corner nose radius ic inscribed circle grade p m k n s h',
      summary: 'How to read the code on a turning insert, one position at a time. Type any code into the decoder, or tap a position to see every option.',
      blocks: [
        C('insertcode'),
        NOTE('<b>Reading a code:</b> <span class="mono">C N M G 12 04 08 - PM</span>. Positions 1–4 are letters (shape, clearance, tolerance, type). Positions 5–7 are numbers (size, thickness, corner radius). Positions 8 and 9 (edge and hand) are often left off. Anything after the dash is the maker’s own chipbreaker code. The grade (e.g. P25) is printed on the box, not in the code.'),
        T('ins-examples', 'Worked examples', ['Code', 'What it means', 'Inch equivalent'], insEx, { stack: true }),
        HTML('ins-shapes', 'Shapes at a glance', `<div class="shapes">${['R', 'S', 'C', 'W', 'T', 'D', 'V', 'K'].map(k =>
          `<figure>${shapeSVG(k)}<figcaption><b>${k}</b> ${SHAPE[k][1] ? SHAPE[k][1] + '° ' : ''}${SHAPE[k][0].replace(' (diamond)', '').toLowerCase()}</figcaption></figure>`).join('')}</div>
          <p class="note">Ordered from strongest corner (round) to weakest (35° diamond). A stronger corner takes heavier cuts; a sharper corner reaches into tighter profiles. The dot marks the smallest corner.</p>`),
        T('ins-shape', 'Position 1: Shape', ['Letter', 'Shape', 'Corner angle', 'Typical use'],
          Object.entries(SHAPE).map(([k, v]) => [k, v[0], v[1] ? v[1] + '°' : '—', v[2]]), { stack: true }),
        T('ins-clear', 'Position 2: Clearance (relief) angle', ['Letter', 'Clearance', 'Type'],
          Object.entries(CLEAR).map(([k, v]) => [k, v === null ? 'Special' : v + '°', v === 0 ? 'Negative' : v === null ? 'See maker' : 'Positive']),
          { note: 'Negative inserts (N) are strong, usually double-sided and need a negative holder. Positive inserts cut more freely with less force: best for small or less rigid machines, slender work and boring bars.' }),
        T('ins-tol', 'Position 3: Tolerance class', ['Letter', 'Corner height m mm', 'Thickness s mm', 'Inscribed circle d mm', 'Finish'],
          Object.entries(TOL).map(([k, v]) => [k, ...v]), { stack: true, note: 'M is the everyday class for pressed negative inserts. G is common for ground positive inserts (e.g. CCGT for aluminium). The d tolerance for pressed classes grows with insert size.' }),
        T('ins-type', 'Position 4: Fixing hole and chipbreaker', ['Letter', 'Fixing hole', 'Chipbreaker', 'Held by'],
          Object.entries(TYPE).map(([k, v]) => [k, ...v]), { stack: true, note: 'Most common: G (hole, chipbreaker both sides) on negative inserts such as CNMG, and T (screw hole, chipbreaker one side) on positive inserts such as CCMT.' }),
        T('ins-size', 'Position 5: Size code by shape', ['IC mm', 'IC in', 'C 80°', 'D 55°', 'S 90°', 'T 60°', 'V 35°', 'W 80°'],
          sizeICs.map(ic => [num(ic), inchFrac(ic), ...['C', 'D', 'S', 'T', 'V', 'W'].map(sh => sizeFor(sh, ic))]),
          { note: 'The metric size code is the cutting edge length in whole millimetres, so the same inscribed circle gives different codes for different shapes. For round (R) inserts it is the diameter in mm.' }),
        T('ins-thick', 'Position 6: Thickness', ['Code', 'mm', 'inch'], Object.entries(THICK).map(([k, v]) => [k, String(v), inchFrac(v)]),
          { note: 'A “T” code is a thickness between two whole-number codes, e.g. T3 = 3.97 mm.' }),
        T('ins-radius', 'Position 7: Corner (nose) radius', ['Code', 'Radius mm', 'Inch code', 'Good for'], [
          ['00', 'Sharp', '0', 'Sharp corners; very light cuts'], ['02', '0.2', '0.5', 'Finishing small or slender parts'], ['04', '0.4', '1', 'Finishing and general work'],
          ['08', '0.8', '2', 'General turning: the most common'], ['12', '1.2', '3', 'Roughing'], ['16', '1.6', '4', 'Heavy roughing'],
          ['24', '2.4', '6', 'Heavy roughing'], ['M0', 'Round insert', '—', 'Metric round inserts have no corner radius']
        ], { stack: true, note: 'A larger radius gives a stronger edge and a better finish at a given feed, but more vibration. For finishing, keep the feed per rev below about half the radius.' }),
        T('ins-edge', 'Position 8: Cutting edge condition (optional)', ['Letter', 'Edge'], Object.entries(EDGE).map(([k, v]) => [k, v])),
        T('ins-hand', 'Position 9: Hand (optional)', ['Letter', 'Hand'], Object.entries(HAND).map(([k, v]) => [k, v]),
          { note: 'Most turning inserts are neutral and fit right- or left-hand holders. Hand matters for inserts with a one-sided chipbreaker profile or a lead angle ground in.' }),
        L('Position 10: maker’s chipbreaker code', [
          'Everything after the standard positions (usually after a dash) is chosen by the manufacturer: chipbreaker geometry, edge preparation or wiper corner.',
          'Common patterns: a material letter (P, M, K, N, S, H) and F / M / R for finishing, medium and roughing. Some makers use their own letters entirely.',
          'Two inserts with the same ISO code but different chipbreakers fit the same holder, but cut very differently. Choose the chipbreaker from the maker’s chart for your depth of cut and feed.'
        ], 'ins-maker'),
        T('ins-grades', 'ISO material groups (on the box, not in the code)', ['Group', 'Workpiece materials'],
          GROUPS.map(g => [{ sw: g.sw, t: g.t }, g.m]),
          { note: 'Grades are given as a group and a number, e.g. P15 or M30. A lower number is harder and more wear-resistant (finishing, steady cuts); a higher number is tougher (roughing, interrupted cuts).' }),
        T('ins-inch', 'Inch (ANSI) codes', ['Position', 'Meaning', 'Example: CNMG 432'], [
          ['1–4', 'Same letters as ISO (shape, clearance, tolerance, type)', 'CNMG'],
          ['Size', 'Inscribed circle in 1/8″', '4 = 1/2″'],
          ['Thickness', 'In 1/16″ (halves allowed: 2.5 = 5/32″)', '3 = 3/16″'],
          ['Corner radius', 'In 1/64″ (0.5 = 1/128″, 0 = sharp)', '2 = 1/32″ (0.8 mm)'],
          ['Common pairs', 'CNMG 432 = CNMG 120408 · CNMG 431 = 120404 · TNMG 331 = 160404 · DCMT 32.51 = 11T304 · CCMT 21.51 = 060204 · WNMG 432 = 080408', '']
        ], { stack: true })
      ]
    },
    {
      id: 'holders', title: 'Tool holder codes',
      keywords: 'tool holder toolholder holder iso 5608 6261 ansi boring bar designation identification code mclnr pclnr ddjnr svjbr sclcr mwlnr pssnr clamping lever screw approach angle entering angle lead angle hand shank',
      summary: 'How to read external turning holder and boring bar codes, position by position, and how to match a holder to its insert.',
      blocks: [
        C('holdercode'),
        NOTE('<b>Reading a code:</b> <span class="mono">M C L N R 25 25 M 12</span>. Positions 1–5 are letters: clamping, insert shape, holder style, insert clearance and hand. Then shank height and width (mm), a length letter and the insert size. Positions 2, 4 and 9 must match the insert: an MCLNR …12 holder takes <span class="mono">C N _ _ 12…</span> inserts, such as CNMG 120408.'),
        T('hol-examples', 'Worked examples', ['Code', 'What it means', 'Takes inserts like'], holEx, { stack: true }),
        T('hol-clamp', 'Position 1: Clamping system', ['Letter', 'System', 'How it holds', 'Inserts it takes'],
          Object.entries(CLAMP).map(([k, v]) => [k, ...v]), { stack: true }),
        T('hol-shape', 'Position 2: Insert shape', ['Letter', 'Insert shape'],
          ['C', 'D', 'R', 'S', 'T', 'V', 'W', 'K'].map(k => [k, `${SHAPE[k][0]}${SHAPE[k][1] ? ', ' + SHAPE[k][1] + '°' : ''}`]),
          { note: 'Same letters as position 1 of the insert code. See <a href="#ins-shape">all insert shapes</a>.' }),
        HTML('hol-styles', 'Holder styles: approach angle', `<div class="shapes styles">${['L', 'J', 'G', 'A', 'B', 'R', 'V', 'N', 'S', 'D', 'H', 'P'].map(k =>
          `<figure>${styleSVG(k)}<figcaption><b>${k}</b> ${num(STYLE[k][0], 1)}°</figcaption></figure>`).join('')}</div>
          <p class="note">Viewed from above, feeding along the bar (arrow). The blue line is the main cutting edge and the arc is the approach (entering) angle κr between the cutting edge and the feed direction. Below 90° the corner enters gently and the chip thins, but the tool pushes the work sideways. 90–95° turns up to a square shoulder with little sideways force. Over 90° lets the tool back-profile. Facing styles (C, F, K, U, W, Y) are measured the same way from the facing feed.</p>`),
        T('hol-style', 'Position 3: Holder style and approach angle', ['Letter', 'Approach angle κr', 'Head', 'Typical use'],
          Object.entries(STYLE).map(([k, v]) => [k, num(v[0], 1) + '°', v[1], v[2]]),
          { stack: true, note: 'Inch catalogues often quote a lead angle instead: lead angle = 90° − κr (so a 75° style is a 15° lead). Angles are as used in common catalogues; confirm with the maker’s drawing.' }),
        T('hol-clear', 'Position 4: Insert clearance', ['Letter', 'Insert clearance', 'Holder type'],
          ['N', 'B', 'C', 'P', 'E'].map(k => [k, CLEAR[k] + '°', CLEAR[k] === 0 ? 'Negative' : 'Positive']),
          { note: 'Same letters as position 2 of the insert code. A negative (N) holder tilts the insert to create clearance; a positive holder sits it flatter.' }),
        T('hol-hand', 'Position 5: Hand', ['Letter', 'Hand', 'Cutting direction'], [
          ['R', 'Right-hand', 'Right to left, towards the chuck (the usual direction)'],
          ['L', 'Left-hand', 'Left to right, away from the chuck, or for working close to the chuck jaws'],
          ['N', 'Neutral', 'Both directions; common for profiling with V and D inserts']
        ], { stack: true, note: 'Hand is judged on a conventional lathe with the tool in front of the centre line. Upside-down tooling, rear tool posts and gang-tool lathes can make a left-hand holder cut like a right-hand one.' }),
        T('hol-shank', 'Positions 6 and 7: Shank height and width', ['Code', 'Shank mm', 'Nearest inch shank', 'Typical machine'], [
          ['1010', '10 × 10', '3/8″', 'Small and hobby lathes'], ['1212', '12 × 12', '1/2″', 'Small lathes'], ['1616', '16 × 16', '5/8″', 'Small to medium lathes'],
          ['2020', '20 × 20', '3/4″', 'Medium lathes'], ['2525', '25 × 25', '1″', 'Medium to large lathes, CNC turret'], ['3225', '32 × 25', '1-1/4 × 1″', 'Large lathes'],
          ['3232', '32 × 32', '1-1/4″', 'Large lathes'], ['4040', '40 × 40', '1-1/2″', 'Heavy lathes']
        ], { note: 'Use the largest shank your tool post takes, with the shortest overhang. Check the insert is on the centre line; pack or shim the holder if it is not.' }),
        T('hol-length', 'Position 8: Tool length', ['Letter', 'Length mm'],
          Object.entries(LEN).filter(([, v]) => v).map(([k, v]) => [k, String(v)]).concat([['X', 'Special']])),
        T('hol-edge', 'Position 9: Insert size', ['Code in holder', 'Matching inserts'], [
          ['06', 'C 06… (6.35 mm IC), e.g. CCMT 060204'], ['09', 'C 09… (9.525 mm IC), e.g. CCMT 09T304'], ['11', 'D 11… (9.525 mm IC), e.g. DCMT 11T304'],
          ['12', 'C or S 12… (12.7 mm IC), e.g. CNMG 120408, SNMG 120408'], ['15', 'D 15… (12.7 mm IC), e.g. DNMG 150608'],
          ['16', 'T or V 16… (9.525 mm IC), e.g. TNMG 160404, VBMT 160404'], ['08', 'W 08… (12.7 mm IC), e.g. WNMG 080408']
        ], { stack: true, note: 'The holder size code is the insert’s cutting edge length, the same number as position 5 of the insert code.' }),
        L('Position 10: maker’s options', [
          'Some holders add a suffix for high-pressure coolant, a special pocket, or a quick-change coupling. These are maker-specific.',
          'Quick-change and modular systems (coupling size first, then the ISO letters) follow each maker’s own scheme.'
        ], 'hol-maker'),
        T('hol-bore', 'Boring bars (ISO 6261)', ['Position', 'Meaning', 'Example: S20S-SCLCR09'], [
          ['1', 'Bar type: S steel, A steel with through-coolant, C carbide shank, E carbide shank with through-coolant', 'S = steel'],
          ['2–3', 'Bar diameter in mm', '20 = 20 mm'],
          ['4', 'Length letter (same table as position 8 above)', 'S = 250 mm'],
          ['5–9', 'Clamping, insert shape, style, clearance, hand (as for external holders)', 'SCLCR = screw, 80° diamond, 95°, 7° clearance, right-hand'],
          ['10', 'Insert size', '09 = CCMT 09T3…']
        ], { stack: true, note: 'Keep boring bar overhang under about 4 × diameter for steel bars and 6–7 × for carbide-shank bars; beyond that, use an anti-vibration (damped) bar.' }),
        T('hol-inch', 'Inch (ANSI) holder codes', ['Position', 'Meaning', 'Example: MCLNR 164D'], [
          ['1–5', 'Same letters as ISO', 'MCLNR'],
          ['Shank', 'Square shank size in 1/16″ (two digits)', '16 = 1″ square'],
          ['Insert', 'Insert inscribed circle in 1/8″', '4 = 1/2″ IC (CNMG 43…)'],
          ['Length', 'Letter: A 4″, B 4-1/2″, C 5″, D 6″, E 7″, F 8″', 'D = 6″']
        ], { stack: true }),
        L('Choosing a holder', [
          'Turning and facing with one tool: style L (95°) with C or W inserts. The usual first holder for any lathe.',
          'Profiling with undercuts: style J (93°) with D (55°) or V (35°) inserts. The smaller the insert angle, the deeper it can reach, but the weaker the corner.',
          'Roughing: a lower approach angle (S 45°, R or B 75°) with S or C inserts thins the chip and protects the corner.',
          'Small or less rigid machines: screw-clamped positive holders (S…C, S…B, S…P) cut with less force than negative holders.',
          'Always match the holder’s positions 2, 4 and 9 to the insert’s shape, clearance and size.'
        ])
      ]
    }
  );

  WR.tooling = { decodeInsert, decodeHolder };
})(window.WR);
