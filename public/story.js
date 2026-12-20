import { splitGlyphs, glitchIn } from './glitch.js';

// Sections 03–09 of a person's Wrapped page, built from their entry in team.js.
// Any field that is missing renders as "To be added" so the page keeps its shape.

const PENDING = 'To be added';
const DAY = 864e5;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function pending(tag = 'p') {
  return el(tag, 'story-pending', PENDING);
}

function section(number, title, lead, ...body) {
  const node = el('section', 'story-section');
  const id = 'story-' + number;
  node.setAttribute('aria-labelledby', id);
  const head = el('div', 'story-head');
  head.append(el('span', 'story-num', number));
  const heading = el('h2', null, title);
  heading.id = id;
  head.append(heading);
  if (lead) head.append(el('p', 'story-lead', lead));
  node.append(head, ...body);
  return node;
}

function facts(pairs) {
  const list = el('dl', 'story-facts');
  for (const [term, value] of pairs) {
    const row = el('div');
    row.append(el('dt', null, term), value == null ? pending('dd') : el('dd', null, value));
    list.append(row);
  }
  return list;
}

// Mock start date until team.js has the person's own `joined`.
const MOCK_JOINED = '2025-04-01';

function tenure(person) {
  let joined = new Date((person.joined || MOCK_JOINED) + 'T00:00:00');
  if (isNaN(joined)) joined = new Date(MOCK_JOINED + 'T00:00:00');
  const days = Math.max(0, Math.floor((Date.now() - joined) / DAY));
  // `joinedLabel` swaps the month for a title, like "THE OG".
  const month = person.joinedLabel || joined.toLocaleDateString('en-GB', {month: 'long', year: 'numeric'});
  const node = section('03', 'Days of being Robo', null,
    facts([['Joined Hello Robo', month], ['Days with Hello Robo', days.toLocaleString('en-US') + ' days']]));
  node.classList.add('story-centered', 'story-tenure');
  node.append(dayPile(days, person.dotScale || 1));
  return node;
}

// Small seeded generator, so the pile keeps its shape across resizes.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// One orange dot per day. The first time the section comes into view the dots
// drop from the top of the screen, bounce off the heading and stats (or lodge
// in the gaps between letters) and heap up at the foot of the section. The
// cursor pushes them around afterwards.
function dayPile(count, scale = 1) {
  const canvas = el('canvas', 'story-days');
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const random = seeded(count);
  const gravity = .05, terminal = 3, bounce = .3, friction = .5, substeps = 2;
  const wallBounce = .75, wallNudge = .35;
  const reach = 32, push = 1.8;
  let width = 0, height = 0, radius = 4, base = 0, floorZone = 0;
  let dots = [], spawned = 0, started = false, frame = 0, age = 0, pouring = true;
  let mask = null, coarse = null;
  const COARSE = 8;
  const pointer = {x: 0, y: 0, active: false};

  // Grain size: the pile of `count` grains should be about `base` wide.
  function size() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const pile = parseFloat(getComputedStyle(canvas.parentElement).getPropertyValue('--pile')) / 100 * innerHeight || height * .34;
    floorZone = height - pile;
    base = Math.min(width * (width < 700 ? .9 : .6), pile / .45);
    const cell = base / Math.max(3, Math.round(2 * Math.sqrt(1.2 * count)));
    // 20% larger grains than the plain fit (limits scaled to match).
    // `scale` lets one person's grains run bigger than the fit.
    radius = scale * 1.2 * Math.max(2, Math.min(11.9, cell * .396));
  }

  // Rasterise the section's text into a hit mask, glyph by glyph, so dots
  // collide with the letter shapes rather than their boxes.
  function buildMask() {
    const host = canvas.parentElement;
    const origin = canvas.getBoundingClientRect();
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.ceil(width));
    off.height = Math.max(1, Math.ceil(height));
    const paint = off.getContext('2d');
    paint.fillStyle = '#000';
    for (const pill of host.querySelectorAll('.story-num')) {
      const box = pill.getBoundingClientRect();
      paint.beginPath();
      paint.roundRect(box.left - origin.left, box.top - origin.top, box.width, box.height, box.height / 2);
      paint.fill();
    }
    const walker = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    while (walker.nextNode()) {
      const node = walker.currentNode;
      const parent = node.parentElement;
      if (!parent || parent.closest('.story-num, .sr-only') || !node.textContent.trim()) continue;
      const style = getComputedStyle(parent);
      paint.font = style.fontStyle + ' ' + style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
      const ascent = paint.measureText('M').fontBoundingBoxAscent;
      const text = node.textContent;
      for (let i = 0; i < text.length; i++) {
        if (/\s/.test(text[i])) continue;
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const box = range.getBoundingClientRect();
        if (!box.width) continue;
        paint.fillText(text[i], box.left - origin.left, box.top - origin.top + ascent);
      }
    }
    const pixels = paint.getImageData(0, 0, off.width, off.height).data;
    mask = new Uint8Array(off.width * off.height);
    const cw = Math.ceil(off.width / COARSE);
    coarse = new Uint8Array(cw * Math.ceil(off.height / COARSE));
    for (let y = 0; y < off.height; y++) {
      for (let x = 0; x < off.width; x++) {
        if (pixels[(y * off.width + x) * 4 + 3] > 110) {
          mask[y * off.width + x] = 1;
          coarse[(y / COARSE | 0) * cw + (x / COARSE | 0)] = 1;
        }
      }
    }
    mask.w = off.width; mask.h = off.height; coarse.w = cw;
  }

  function solid(x, y) {
    x = x | 0; y = y | 0;
    return x >= 0 && y >= 0 && x < mask.w && y < mask.h && mask[y * mask.w + x] === 1;
  }

  function nearText(x, y) {
    const r = radius + 1;
    for (let cy = Math.max(0, (y - r) / COARSE | 0); cy <= (y + r) / COARSE; cy++) {
      for (let cx = Math.max(0, (x - r) / COARSE | 0); cx <= (x + r) / COARSE; cx++) {
        if (coarse[cy * coarse.w + cx]) return true;
      }
    }
    return false;
  }

  // Push a dot out of any letter it overlaps, and bounce its velocity.
  function collideText(dot) {
    if (!mask || dot.y + radius < 0 || !nearText(dot.x, dot.y)) return 0;
    let hit = 0;
    for (let attempt = 0; attempt < 6; attempt++) {
      let nx = 0, ny = 0, overlap = 0;
      const r = radius;
      for (let oy = -r; oy <= r; oy += 1) {
        for (let ox = -r; ox <= r; ox += 1) {
          if (ox * ox + oy * oy > r * r) continue;
          if (solid(dot.x + ox, dot.y + oy)) { nx -= ox; ny -= oy; overlap++; }
        }
      }
      if (!overlap) break;
      const length = Math.hypot(nx, ny) || 1;
      nx /= length; ny /= length;
      if (!Math.hypot(nx, ny)) ny = -1;
      hit = Math.max(hit, -ny);
      const depth = Math.min(r, Math.max(.2, overlap / (r * 2)));
      // Move the previous position too, so the correction adds no velocity.
      dot.x += nx * depth; dot.y += ny * depth;
      dot.px += nx * depth; dot.py += ny * depth;
      // Reflect the normal part of the velocity, damp the tangential part.
      const vx = dot.x - dot.px, vy = dot.y - dot.py;
      const vn = vx * nx + vy * ny;
      if (Math.abs(vx) + Math.abs(vy) < .3) {
        // A slow contact just stops the dot, so it can rest on a letter.
        dot.px = dot.x; dot.py = dot.y;
      } else if (vn < 0) {
        const restitution = vn > -1 ? 0 : bounce;
        const tx = vx - vn * nx, ty = vy - vn * ny;
        dot.px = dot.x - (tx * friction - vn * restitution * nx);
        dot.py = dot.y - (ty * friction - vn * restitution * ny);
      }
    }
    return hit;
  }

  function spawn() {
    const x = width / 2 + ((random() + random() + random()) / 3 - .5) * base * 1.1;
    const y = -radius - random() * 40;
    dots.push({x, y, px: x - (random() - .5) * 1.2, py: y - 1, drift: random() < .5 ? -1 : 1});
  }

  // Dots overlapping each other are pushed apart, via a spatial grid.
  function separate() {
    const cell = radius * 2;
    const grid = new Map();
    for (const dot of dots) {
      const key = (dot.x / cell | 0) + ',' + (dot.y / cell | 0);
      let bucket = grid.get(key);
      if (!bucket) grid.set(key, bucket = []);
      bucket.push(dot);
    }
    const min = radius * 2, min2 = min * min;
    for (const dot of dots) {
      const gx = dot.x / cell | 0, gy = dot.y / cell | 0;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const bucket = grid.get((gx + i) + ',' + (gy + j));
        if (!bucket) continue;
        for (const other of bucket) {
          if (other === dot || (dot.asleep && other.asleep)) continue;
          const dx = other.x - dot.x, dy = other.y - dot.y;
          const d2 = dx * dx + dy * dy;
          if (d2 >= min2 || d2 === 0) continue;
          // A sleeping dot doesn't budge; the awake one takes the whole correction.
          const d = Math.sqrt(d2), overlap = (min - d) / d;
          const mine = dot.asleep ? 0 : other.asleep ? 1 : .5;
          dot.x -= dx * overlap * mine; dot.y -= dy * overlap * mine;
          other.x += dx * overlap * (1 - mine); other.y += dy * overlap * (1 - mine);
          // Grains grip each other only down in the pile, so they heap there
          // but pour off the text like sand instead of building up on it.
          const grip = dot.y > floorZone ? .22 : .01;
          dot.px += (dot.x - dot.px) * grip; other.px += (other.x - other.px) * grip;
        }
      }
    }
  }

  // Verlet integration. A dot that has stayed still for half a second falls
  // asleep and is frozen in place, so a settled pile never jitters; the
  // cursor wakes the dots it reaches.
  function step() {
    const g = gravity / (substeps * substeps);
    const cap = terminal / substeps;
    for (let s = 0; s < substeps; s++) {
      for (const dot of dots) {
        if (pointer.active) {
          const dx = dot.x - pointer.x, dy = dot.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < reach && distance > .01) {
            dot.asleep = false; dot.rest = 0; dot.ax = undefined;
            const strength = (1 - distance / reach) ** 2 * push / substeps;
            dot.x += dx / distance * strength;
            dot.y += dy / distance * strength;
          }
        }
        if (dot.asleep) continue;
        const vx = (dot.x - dot.px) * .998;
        const vy = Math.min(cap, (dot.y - dot.py) * .998);
        dot.px = dot.x; dot.py = dot.y;
        dot.x += vx; dot.y += vy + g;
      }
      separate();
      for (const dot of dots) {
        if (dot.asleep) continue;
        // While they pour in, a dot resting on top of a letter is nudged
        // sideways so most roll off; the rest stay for the cursor to push.
        const upward = collideText(dot);
        if (upward > .7 && pouring) dot.px -= dot.drift * .12 / substeps;
        if (dot.y > height - radius) {
          const vy = dot.y - dot.py;
          dot.y = height - radius;
          dot.py = dot.y + (vy > 1 ? vy * bounce : 0);
          dot.px = dot.x - (dot.x - dot.px) * friction;
        }
        // Springy side walls: a dot bounces back off a wall, and one resting
        // against it is nudged inward, so dots can't stack into towers there.
        for (const side of [-1, 1]) {
          const wall = side < 0 ? radius : width - radius;
          if ((dot.x - wall) * side <= 0) continue;
          const vx = dot.x - dot.px;
          dot.x = wall;
          dot.px = dot.x + vx * wallBounce + side * wallNudge / substeps;
        }
      }
    }
    let awake = 0;
    for (const dot of dots) {
      if (dot.asleep) continue;
      // Asleep once it has stayed within a pixel of one spot for half a
      // second, even if it is still wobbling in a gap between letters.
      if (dot.ax === undefined || Math.abs(dot.x - dot.ax) + Math.abs(dot.y - dot.ay) > 1.2) {
        dot.ax = dot.x; dot.ay = dot.y; dot.rest = 0;
      } else dot.rest++;
      if (dot.rest > 30) { dot.asleep = true; dot.px = dot.x; dot.py = dot.y; }
      else awake++;
    }
    return awake;
  }

  function draw() {
    context.clearRect(0, 0, width, height);
    context.fillStyle = getComputedStyle(canvas).color;
    context.beginPath();
    for (const dot of dots) {
      context.moveTo(dot.x + radius, dot.y);
      context.arc(dot.x, dot.y, radius, 0, Math.PI * 2);
    }
    context.fill();
  }

  // About 3 seconds of dots falling in, then the simulation sleeps once
  // everything is at rest.
  const perFrame = Math.max(1, Math.ceil(count / 180));
  function tick() {
    frame = 0;
    age++;
    pouring = age < count / perFrame + 150;
    for (let i = 0; i < perFrame && spawned < count; i++, spawned++) spawn();
    const awake = step();
    draw();
    if (awake || spawned < count || pointer.active) frame = requestAnimationFrame(tick);
  }
  function wake() {
    if (!frame && started) frame = requestAnimationFrame(tick);
  }

  // With reduced motion, the dots appear already heaped, without falling.
  function settleInstantly() {
    const columns = Math.max(3, Math.round(2 * Math.sqrt(1.2 * count)));
    const cell = base / columns, rowStep = cell * .85;
    const heights = new Array(columns).fill(0);
    const left = (width - base) / 2;
    dots = [];
    for (let i = 0; i < count; i++) {
      let column = Math.min(columns - 1, Math.floor((random() + random()) / 2 * columns));
      for (;;) {
        const l = column > 0 && heights[column - 1] < heights[column] - 1;
        const r = column < columns - 1 && heights[column + 1] < heights[column] - 1;
        if (!l && !r) break;
        column += l && r ? (random() < .5 ? -1 : 1) : l ? -1 : 1;
      }
      const row = heights[column]++;
      const x = left + (column + .5 + (random() - .5) * .5) * cell;
      const y = height - (row + .5) * rowStep - random() * rowStep * .3;
      dots.push({x, y, px: x, py: y});
    }
    spawned = count;
    draw();
  }

  async function start() {
    if (started) return;
    started = true;
    await document.fonts.ready;
    size();
    lastWidth = width;
    buildMask();
    if (reduced.matches) { settleInstantly(); return; }
    wake();
  }

  function track(event) {
    if (!hover.matches || reduced.matches || !started) return;
    const box = canvas.getBoundingClientRect();
    pointer.x = event.clientX - box.left;
    pointer.y = event.clientY - box.top;
    pointer.active = true;
    wake();
  }
  function release() {
    pointer.active = false;
    wake();
  }

  // The dots start falling once the section's headline has glitched in.
  const appear = {
    listen(event) {
      if (!canvas.isConnected) { appear.disconnect(); return; }
      if (!event.target.contains(canvas)) return;
      appear.disconnect();
      start();
    },
    disconnect() { document.removeEventListener('headline-settled', appear.listen); },
  };
  document.addEventListener('headline-settled', appear.listen);
  let lastWidth = 0;
  const resize = new ResizeObserver(() => {
    if (!canvas.isConnected) { resize.disconnect(); appear.disconnect(); cancelAnimationFrame(frame); return; }
    if (!started || !canvas.clientWidth) return;
    const scale = lastWidth ? canvas.clientWidth / lastWidth : 1;
    size();
    buildMask();
    for (const dot of dots) { dot.x *= scale; dot.px *= scale; dot.asleep = false; dot.rest = 0; }
    lastWidth = width;
    draw();
    wake();
  });
  queueMicrotask(() => {
    const host = canvas.parentElement;
    resize.observe(canvas);
    host.addEventListener('pointermove', track);
    host.addEventListener('pointerleave', release);
  });
  return canvas;
}

// Real collaborators when team.js lists them; until then a mock of Vlad, Shak
// and Olya (topped up from the team for those three themselves) with made-up project counts.
const MOCK_COLLABORATORS = ['vlad', 'shak', 'olya'];
const MOCK_PROJECT_COUNTS = [12, 9, 7];
const SVG_NS = 'http://www.w3.org/2000/svg';

function svg(tag, attrs, text) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (text != null) node.textContent = text;
  return node;
}

// A full circle of radius r around (200, 200), starting at 9 o'clock.
// Clockwise runs over the top (letters stand outward); counter-clockwise runs
// under the bottom (letters stand inward), so both read left to right.
function arc(r, clockwise) {
  const sweep = clockwise ? 1 : 0;
  return `M ${200 - r},200 A ${r},${r} 0 1,${sweep} ${200 + r},200 A ${r},${r} 0 1,${sweep} ${200 - r},200`;
}

function curved(id, r, clockwise, offset, className, text) {
  const path = svg('path', {id, d: arc(r, clockwise), fill: 'none'});
  const label = svg('text', {class: className});
  const along = svg('textPath', {href: '#' + id, startOffset: offset, 'text-anchor': 'middle'}, text);
  label.append(along);
  return [path, label];
}

// Three orbits, biggest first: the name runs over the top left, a line about
// the two of you down the right, the rank under the bottom right.
function topTeammates(person, people, setPortrait) {
  // A collaborator is a teammate id, or {id, note} to give the line about the two of you.
  // Or {group: [ids], name, note}: several teammates tumbling into one orbit.
  const notes = new Map();
  const listed = (person.collaborators || []).map(entry => {
    if (Array.isArray(entry?.group)) {
      const members = entry.group.map(id => people.find(p => p.id === id)).filter(Boolean);
      if (!members.length) return null;
      const group = {name: entry.name || 'Everyone', members};
      if (entry.note) notes.set(group, entry.note);
      return group;
    }
    const mate = people.find(p => p.id === (entry?.id ?? entry));
    if (mate && entry?.note) notes.set(mate, entry.note);
    return mate;
  }).filter(Boolean);
  const others = people.filter(p => p.id !== person.id);
  const mock = MOCK_COLLABORATORS.map(id => others.find(p => p.id === id)).filter(Boolean);
  const mates = listed.length ? listed.slice(0, 3)
    : [...mock, ...others.filter(p => !mock.includes(p))].slice(0, 3);
  const shared = (person.projects || []).map(item => item.name).filter(Boolean);
  const list = el('ol', 'story-orbits');
  mates.forEach((mate, index) => {
    const item = el('li', 'story-orbit');
    const first = mate.name.split(' ')[0];
    const line = notes.get(mate) || (shared[index]
      ? 'You two spent countless hours on ' + shared[index]
      : 'You two shared ' + MOCK_PROJECT_COUNTS[index] + ' projects');
    const label = mate.members ? `${mate.name}: ${mate.members.map(m => m.name).join(', ')}` : mate.name;
    item.setAttribute('aria-label', mate.members ? label : `${index + 1}. ${label}. ${line}`);
    const id = `story-orbit-${person.id}-${index}`;
    // Each part is its own layer: the ring, and one full-size SVG per label, so the
    // entrance can move a label by turning its whole SVG (on the GPU) instead of
    // repainting one big drawing every frame.
    const layer = (...children) => {
      const art = svg('svg', {viewBox: '0 0 400 400', 'aria-hidden': 'true', class: 'story-orbit-art'});
      art.append(...children);
      return art;
    };
    // The ring is a plain bordered circle; its entrance sweeps a mask round from 12 o'clock.
    const ring = el('span', 'story-orbit-ring');
    ring.setAttribute('aria-hidden', 'true');
    // A group orbit carries only its name, so the heap of portraits has the room.
    const labels = mate.members
      ? [layer(...curved(id + '-name', 142, true, '14%', 'story-orbit-name', first))]
      : [
        layer(...curved(id + '-name', 142, true, '14%', 'story-orbit-name', first)),
        layer(...curved(id + '-line', 172, true, '41%', 'story-orbit-line', line)),
        layer(...curved(id + '-rank', 176, false, '36%', 'story-orbit-rank', 'N ' + (index + 1))),
      ];
    labels.forEach(label => label.classList.add('story-orbit-label'));
    let photo;
    if (mate.members) {
      photo = portraitPile(mate.members, setPortrait);
      item.drop = photo.drop;
      item.undrop = photo.undrop;
    } else {
      photo = el('span', 'photo story-orbit-photo');
      setPortrait(photo, mate);
    }
    photo.setAttribute('aria-hidden', 'true');
    item.append(ring, photo, ...labels);
    list.append(item);
  });
  orbitEntrance(list);
  return list;
}

// Several portraits in one orbit: they drop in through the top of the circle,
// knock into each other and settle in a heap at the bottom, like the day balls.
// Positions are in units of the circle's radius, measured from its centre.
function portraitPile(members, setPortrait) {
  const pile = el('span', 'story-orbit-photo story-orbit-pile');
  const r = members.length > 4 ? .25 : .31;
  const random = seeded(members.length * 7919);
  const balls = members.map(member => {
    const photo = el('span', 'photo story-pile-photo');
    photo.style.width = (r * 100) + '%';
    setPortrait(photo, member);
    pile.append(photo);
    return {photo, x: 0, y: 0, px: 0, py: 0, inside: false};
  });
  // Many relaxation passes a frame, so a stack holds its shape instead of the
  // lower portraits sinking into each other under the weight above.
  const gravity = .0016, passes = 12;
  let frame = 0, start = 0, settledFor = 0;

  function place() {
    for (const b of balls) b.photo.style.transform = `translate(${((b.x - r) / (2 * r) * 100).toFixed(2)}%, ${((b.y - r) / (2 * r) * 100).toFixed(2)}%)`;
  }
  function reset() {
    cancelAnimationFrame(frame);
    balls.forEach((b, i) => {
      b.x = b.px = (random() - .5) * .7;
      b.y = b.py = -1 - r - i * (2.1 * r);
      b.inside = false;
    });
    settledFor = 0;
    place();
  }
  function step() {
    let moving = 0;
    for (const b of balls) {
      const vx = (b.x - b.px) * .995, vy = (b.y - b.py) * .995;
      b.px = b.x; b.py = b.y;
      b.x += vx; b.y += vy + gravity;
    }
    for (let k = 0; k < passes; k++) {
      for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
        const a = balls[i], b = balls[j];
        if (!a.inside && !b.inside) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-6, overlap = 2 * r - d;
        if (overlap <= 0) continue;
        const nx = dx / d, ny = dy / d, ha = overlap / 2;
        a.x -= nx * ha; a.y -= ny * ha; b.x += nx * ha; b.y += ny * ha;
      }
      // The rim: a portrait that has dropped in stays inside the bowl.
      for (const b of balls) {
        const d = Math.hypot(b.x, b.y), limit = 1 - r;
        if (!b.inside) { if (d < limit) b.inside = true; else continue; }
        if (d > limit) { b.x *= limit / d; b.y *= limit / d; }
      }
    }
    // Contact friction: portraits touching something lose some sideways drift.
    for (const b of balls) {
      if (!b.inside) continue;
      const touching = Math.hypot(b.x, b.y) > 1 - r - .005
        || balls.some(o => o !== b && Math.hypot(o.x - b.x, o.y - b.y) < 2 * r + .005);
      if (touching) { b.px += (b.x - b.px) * .08; b.py += (b.y - b.py) * .08; }
    }
    for (const b of balls) moving = Math.max(moving, Math.hypot(b.x - b.px, b.y - b.py));
    return moving;
  }
  function run(now) {
    if (now >= start) {
      settledFor = step() < .0004 ? settledFor + 1 : 0;
      place();
      if (settledFor > 30) return;
    }
    frame = requestAnimationFrame(run);
  }
  pile.undrop = reset;
  pile.drop = delay => {
    reset();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (let i = 0; i < 1200; i++) step();
      place();
      return;
    }
    start = performance.now() + delay;
    frame = requestAnimationFrame(run);
  };
  reset();
  // Without the entrance (reduced motion), show the heap already settled.
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) pile.drop(0);
  return pile;
}

// Once the headline has glitched in, each orbit enters in turn, biggest first:
// its ring draws itself from 12 o'clock, the photo grows into the middle, then
// the name, line and rank glitch along the curve into place. It plays again
// each time the section scrolls back in. Only the thin ring's mask repaints;
// the photo and labels move by transform and opacity alone.
const EASE_OUT = 'cubic-bezier(.23, 1, .32, 1)';
function orbitEntrance(list) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches) return;
  let playing = [];
  list.classList.add('is-waiting');
  const reset = () => {
    playing.forEach(animation => animation.cancel());
    playing = [];
    [...list.children].forEach(item => item.undrop?.());
    list.classList.remove('is-entering');
  };
  const enter = () => {
    reset();
    [...list.children].forEach((item, index) => {
      const at = index * 160;
      playing.push(item.querySelector('.story-orbit-ring').animate(
        [{'--sweep': '0deg'}, {'--sweep': '360deg'}],
        {duration: 700, delay: at, easing: EASE_OUT, fill: 'backwards'}));
      if (item.drop) item.drop(at + 160);
      else playing.push(item.querySelector('.story-orbit-photo').animate(
        [{opacity: 0, transform: 'scale(.6)'}, {opacity: 1, transform: 'none'}],
        {duration: 520, delay: at + 160, easing: EASE_OUT, fill: 'backwards'}));
      item.querySelectorAll('.story-orbit-label').forEach((label, order) => {
        // The glitch's sideways jitter, turned into a nudge along the circle.
        const nudge = (Math.random() < .5 ? -1 : 1) * (5 + Math.random() * 5);
        playing.push(label.animate([
          {opacity: 0, transform: `rotate(${nudge}deg)`},
          {opacity: 1, transform: `rotate(${-nudge * .7}deg)`, offset: .25},
          {opacity: 1, transform: `rotate(${nudge * .3}deg)`, offset: .69},
          {opacity: 1, transform: 'none'},
        ].map(frame => ({...frame, easing: 'steps(1, end)'})),
        {duration: 150 + Math.random() * 120, delay: at + 380 + order * 90, fill: 'backwards'}));
      });
    });
    list.classList.remove('is-waiting');
    list.classList.add('is-entering');
    Promise.all(playing.map(animation => animation.finished)).then(() => list.classList.remove('is-entering'), () => {});
  };
  const settled = event => {
    if (!list.isConnected) { document.removeEventListener('headline-settled', settled); return; }
    if (event.target.contains(list)) enter();
  };
  document.addEventListener('headline-settled', settled);
  // Hide them again once the section is off screen, ready for the next entrance.
  const watch = new IntersectionObserver(([entry]) => {
    if (!list.isConnected) { watch.disconnect(); document.removeEventListener('headline-settled', settled); return; }
    if (!entry.isIntersecting) { reset(); list.classList.add('is-waiting'); }
  });
  queueMicrotask(() => watch.observe(list));
}

// Mock "year" cards until team.js has a person's own.
const MOCK_YEAR = {
  clients: [
    {name: 'Geolava', note: 'Hantz or Hudson, you made it work'},
    {name: 'Surfair', note: 'Hantz or Hudson, you made it work'},
  ],
  industry: {name: 'Geospatial', note: 'Looks like you loved working with maps or they loved working with you. This is the most common industry in your projects.'},
  superpower: {name: 'Design system master chief', note: 'You’re the go to and master of design systems, no one and I mean no one can work them like you do.'},
};

// The person's clients, top industry and superpower: from `year` in team.js,
// else worked out from their projects, else the mock.
function yearCards(person) {
  const own = person.year || {};
  const list = person.projects || [];
  const clients = own.clients
    || (list.length ? [...new Set(list.map(item => item.client).filter(Boolean))].map(name => ({name})) : MOCK_YEAR.clients);
  let industry = own.industry;
  if (!industry && list.length) {
    const tally = new Map();
    for (const item of list) if (item.industry) tally.set(item.industry, (tally.get(item.industry) || 0) + 1);
    const top = [...tally].sort((x, y) => y[1] - x[1])[0];
    if (top) industry = {name: top[0], note: 'The most common industry in your projects.'};
  }
  return [
    {label: 'Clients', entries: clients.slice(0, 3)},
    {label: 'Industries', entries: [industry || MOCK_YEAR.industry]},
    {label: 'Your superpower', entries: [own.superpower || MOCK_YEAR.superpower]},
  ];
}

// 04: an orange screen that stays pinned while you scroll through it. The first
// stop shows the title and three labels; each further stop raises one card.
function projects(person) {
  const cards = yearCards(person);
  const node = section('04', 'What a year it was', null);
  node.classList.add('story-year');
  node.style.setProperty('--steps', cards.length + 1);
  const stage = el('div', 'story-year-stage');
  stage.append(...node.childNodes);
  const grid = el('div', 'story-year-grid');
  for (const {label, entries} of cards) {
    const column = el('div', 'story-year-column');
    const body = el('div', 'story-year-card');
    entries.forEach((entry, index) => {
      if (index) body.append(el('span', 'story-year-dots', '•●•'));
      body.append(el('p', 'story-year-name', entry.name), entry.note ? el('p', 'story-year-note', entry.note) : '');
    });
    const card = el('div', 'story-year-panel');
    card.append(body, el('span', 'story-year-foot'));
    column.append(el('h3', 'story-year-label', label), card);
    grid.append(column);
  }
  stage.append(grid);
  node.append(stage);
  // Invisible scroll stops, one screen apart, so snapping and the pager stop at each card.
  for (let i = 1; i <= cards.length; i++) {
    const stop = el('span', 'story-step');
    stop.style.top = (i * 100) + 'svh';
    node.append(stop);
  }
  yearReveal(node, grid);
  return node;
}

// Shows as many cards as stops scrolled past; each one rises in, then its
// type glitches in. Scrolling back hides them again.
function yearReveal(node, grid) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const columns = [...grid.children];
  let shown = 0, frame = 0;
  const update = () => {
    frame = 0;
    if (!node.isConnected) { removeEventListener('scroll', queue); return; }
    const passed = Math.round(-node.getBoundingClientRect().top / innerHeight);
    const next = Math.max(0, Math.min(columns.length, passed));
    if (next === shown) return;
    columns.forEach((column, index) => {
      const visible = index < next;
      const card = column.querySelector('.story-year-panel');
      if (visible === column.classList.contains('is-shown')) return;
      column.classList.toggle('is-shown', visible);
      if (visible && !reduced.matches)
        for (const letter of splitOnce(card)) glitchIn(letter, 720 + Math.random() * 380);
    });
    shown = next;
  };
  const queue = () => { if (!frame) frame = requestAnimationFrame(update); };
  addEventListener('scroll', queue, {passive: true});
  queueMicrotask(update);
}

// The card's text split into glyphs the first time it is shown.
function splitOnce(card) {
  if (!card.dataset.split) {
    card.dataset.split = '1';
    for (const text of card.querySelectorAll('.story-year-name, .story-year-note')) splitGlyphs(text, 'glyph', true);
  }
  return card.querySelectorAll('.glyph');
}

function collaborators(person, people, setPortrait) {
  const node = section('05', 'Better together.', 'People that made your days brighter and designs prettier', topTeammates(person, people, setPortrait));
  node.classList.add('story-together');
  return node;
}

// Mock emojis until team.js has a person's own three.
const MOCK_EMOJIS = ['😄', '🫠', '👹'];
const REEL_POOL = ['😄', '🫠', '👹', '🔥', '🎉', '🤖', '💡', '🚀', '👀', '🙌', '😂', '💯', '🥲', '✨', '🍕', '🤝', '😎', '🧠', '☕', '🫡'];

// Three slot-machine reels: each spins through random emojis and lands on the
// person's own, left to right. Spins again every time the section scrolls in.
function slotMachine(row, emojis) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const reels = emojis.map(emoji => {
    const frame = el('span', 'story-reel');
    const strip = el('span', 'story-reel-strip');
    frame.append(strip);
    row.append(frame);
    return {emoji, strip, animation: null};
  });
  // Before the spin every reel shows the same emoji; the spin lands on the person's three.
  const START = '🤖';
  function fill(reel, spins) {
    const cells = [START];
    for (let i = 0; i < spins; i++) {
      let pick;
      do pick = REEL_POOL[Math.floor(Math.random() * REEL_POOL.length)];
      while (pick === reel.emoji || pick === cells[cells.length - 1]);
      cells.push(pick);
    }
    if (spins) cells.push(reel.emoji);
    reel.strip.replaceChildren(...cells.map(emoji => el('span', null, emoji)));
    return cells.length;
  }
  function spin() {
    reels.forEach((reel, i) => {
      reel.animation?.cancel();
      const count = fill(reel, 16 + i * 6);
      const end = `translateY(${-(count - 1) / count * 100}%)`;
      reel.animation = reel.strip.animate([
        {transform: 'translateY(0)', filter: 'blur(0)'},
        {filter: 'blur(4px)', offset: .15},
        {filter: 'blur(3px)', offset: .6},
        {transform: end, filter: 'blur(0)'},
      ], {duration: 1300 + i * 500, easing: 'cubic-bezier(.2, .7, .25, 1.06)', fill: 'forwards'});
    });
  }
  // Back to the matching start emojis, ready to spin again.
  function reset() {
    reels.forEach(reel => { reel.animation?.cancel(); fill(reel, 0); });
  }
  if (reduced.matches) {
    reels.forEach(reel => reel.strip.replaceChildren(el('span', null, reel.emoji)));
    return;
  }
  reset();
  // Spin once the section's headline has glitched in; reset when it leaves.
  const settled = event => {
    if (!row.isConnected) { document.removeEventListener('headline-settled', settled); return; }
    if (event.target.contains(row)) spin();
  };
  document.addEventListener('headline-settled', settled);
  const watch = new IntersectionObserver(([entry]) => {
    if (!row.isConnected) { watch.disconnect(); document.removeEventListener('headline-settled', settled); return; }
    if (!entry.isIntersecting) reset();
  });
  watch.observe(row);
}
function slack(person) {
  const emojis = (person.emojis?.length ? person.emojis : MOCK_EMOJIS).slice(0, 3);
  const row = el('p', 'story-emojis');
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', 'Your three emojis: ' + emojis.join(' '));
  slotMachine(row, emojis);
  const node = section('06', 'Your year in emojis', null, row);
  node.classList.add('story-centered');
  return node;
}

// Placeholder until real archetypes are written for each person.
const MOCK_ARCHETYPE = {
  name: 'Cat loving robot C-130',
  description: 'This year you’ve done outstanding work in design but the best part was having a cat by your side.',
  image: 'archetype-robot.webp'
};

function archetype(person) {
  const type = person.archetype?.name ? {...MOCK_ARCHETYPE, ...person.archetype} : MOCK_ARCHETYPE;
  const node = section('07', 'Your archetype is ready', null, archetypeCard(person, type));
  node.classList.add('story-archetype');
  if (type.background) node.style.setProperty('--arch-bg', `url('./${type.background}')`);
  // The design shows only the card on the painting; the heading stays for screen readers.
  node.querySelector('.story-head').classList.add('sr-only');
  return node;
}

// A Polaroid laid on a still-life table: it slides up from the bottom of the
// screen as a blank white card, then its print and paper texture develop together. It tilts toward the pointer with a soft glare.
function archetypeCard(person, type) {
  const card = el('div', 'arch-card is-waiting');
  card.tabIndex = 0;
  card.setAttribute('role', 'group');
  card.setAttribute('aria-label', 'Archetype card: ' + type.name);
  const tilt = el('div', 'arch-tilt');
  const face = el('div', 'arch-face');
  const art = el('img', type.crop === false ? 'arch-art arch-art--whole' : 'arch-art');
  // Exact placement from Figma: [left, top, size] in pixels on the 524px-wide card.
  if (Array.isArray(type.art)) {
    const [left, top, size] = type.art.map(px => (px / 5.24).toFixed(2) + 'cqw');
    art.classList.add('arch-art--whole');
    Object.assign(art.style, {left, top, width: size});
  }
  art.src = type.image;
  art.alt = '';
  art.decoding = 'async';
  const print = el('div', 'arch-print');
  // Title and description flow together, so a one-line title pulls the text up.
  const copy = el('div', 'arch-copy');
  const name = el('p', 'arch-name', type.name);
  if (type.nameLineHeight) name.style.lineHeight = type.nameLineHeight;
  copy.append(name, el('p', 'arch-desc', type.description || ''));
  print.append(el('span', 'arch-owner', person.name), el('span', 'arch-year', '2026'), copy, art);
  face.append(print, el('span', 'arch-texture'));
  tilt.append(el('span', 'arch-frame'), face, el('span', 'arch-glare'));
  card.append(tilt);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover)');
  card.addEventListener('pointermove', event => {
    if (reduced.matches || event.pointerType === 'touch' && !fine.matches && event.buttons === 0) return;
    if (card.classList.contains('is-waiting')) return;
    const box = card.getBoundingClientRect();
    const x = (event.clientX - box.left) / box.width, y = (event.clientY - box.top) / box.height;
    card.style.setProperty('--rx', ((.5 - y) * 16).toFixed(2) + 'deg');
    card.style.setProperty('--ry', ((x - .5) * 20).toFixed(2) + 'deg');
    card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
    card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
    card.classList.add('is-held');
  });
  const rest = () => {
    card.classList.remove('is-held');
    for (const name of ['--rx', '--ry', '--mx', '--my']) card.style.removeProperty(name);
  };
  card.addEventListener('pointerleave', rest);
  card.addEventListener('pointercancel', rest);

  // Slides in once the section is mostly on screen, develops when it lands,
  // and goes back below the fold, blank, when the section leaves.
  const section = () => card.closest('.story-archetype') || card;
  card.addEventListener('transitionend', event => {
    if (event.target === card && event.propertyName === 'translate' && !card.classList.contains('is-waiting')) card.classList.add('is-developed');
  });
  const watch = new IntersectionObserver(([entry]) => {
    if (!card.isConnected) { watch.disconnect(); return; }
    if (entry.intersectionRatio >= .55) {
      if (card.classList.contains('is-waiting')) {
        card.classList.remove('is-waiting');
        section().classList.add('is-shown');
        if (reduced.matches) card.classList.add('is-developed');
      }
    } else if (!entry.isIntersecting) {
      card.classList.add('is-waiting'); card.classList.remove('is-developed'); rest();
      section().classList.remove('is-shown');
    }
  }, {threshold: [0, .55]});
  requestAnimationFrame(() => watch.observe(section()));
  return card;
}

// Closing message (Figma "Shot 43"): the intro is shared, the quote is each teammate's own `closing`.
const MOCK_CLOSING = {
  intro: 'I always try to learn from the people around me.\nAnd because I work with you guys the most, I learn a lot from you. I wanted to tell you a few things I’ve noticed this year, and what I’ve learned from you.',
  author: 'Shak'
};

// 08: the company's closing message, on a big orange disc that opens up as the
// section arrives.
function closing(person) {
  const message = typeof person.closing === 'string' ? {...MOCK_CLOSING, text: person.closing}
    : person.closing?.text ? {...MOCK_CLOSING, ...person.closing} : MOCK_CLOSING;
  const node = el('section', 'story-section story-closing');
  node.setAttribute('aria-labelledby', 'story-08');
  const heading = el('h2', 'sr-only', 'A closing message from Hello Robo');
  heading.id = 'story-08';
  const disc = el('span', 'closing-disc is-waiting');
  disc.setAttribute('aria-hidden', 'true');
  const brand = el('p', 'closing-brand');
  brand.append('Hello Robo', el('br'), 'Wrapped 2026');
  const body = el('figure', 'closing-body');
  const quote = el('blockquote', 'closing-quote');
  if (message.intro) quote.append(el('p', 'closing-intro', message.intro));
  quote.append(message.text ? el('p', 'story-quote', message.text) : pending());
  const by = el('figcaption', 'closing-by');
  const rule = el('span', 'closing-rule is-waiting');
  // The name is kept out of the section's glitch so it can follow the line.
  const author = el('span', 'closing-author is-waiting', message.author);
  by.append(rule, author);
  body.append(quote, by);
  node.append(disc, heading, brand, body);

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // The line draws out toward the name once the message has glitched in.
  const settled = event => {
    if (!node.isConnected) { document.removeEventListener('headline-settled', settled); return; }
    if (event.target === node) rule.classList.remove('is-waiting');
  };
  // Once the line reaches the end, the name glitches in.
  let glyphs = null;
  rule.addEventListener('transitionend', () => {
    if (rule.classList.contains('is-waiting')) return;
    glyphs ??= [...splitGlyphs(author, 'glyph', true)];
    author.classList.remove('is-waiting');
    for (const letter of glyphs) glitchIn(letter, Math.random() * 260);
  });
  document.addEventListener('headline-settled', settled);
  const watch = new IntersectionObserver(([entry]) => {
    if (!node.isConnected) { watch.disconnect(); document.removeEventListener('headline-settled', settled); return; }
    if (entry.isIntersecting && entry.intersectionRect.height >= entry.rootBounds.height * .3) disc.classList.remove('is-waiting');
    else if (!entry.isIntersecting) { disc.classList.add('is-waiting'); rule.classList.add('is-waiting'); author.classList.add('is-waiting'); }
  }, {threshold: Array.from({length: 11}, (_, i) => i / 10)});
  watch.observe(node);
  if (reduced.matches) for (const part of [disc, rule, author]) part.classList.remove('is-waiting');
  return node;
}

export function renderStory(root, person, people, setPortrait) {
  root.replaceChildren(
    tenure(person),
    projects(person),
    collaborators(person, people, setPortrait),
    slack(person),
    archetype(person),
    // `closing: false` drops the orange closing disc, so the page goes straight to the wishes.
    ...(person.closing === false ? [] : [closing(person)])
  );
}
