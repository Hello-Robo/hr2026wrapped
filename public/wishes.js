// The sprite uses the MIT-licensed Houdini simulation by nagasawa (ITEM Inc.).
// Source: github.com/item-develop/paper-crumple-demo. See paper-license.txt.
import { advanceFloor, dragAcrossFloor, resolveContacts } from './paper-physics.js';

const pile = document.querySelector('#paper-pile');
const empty = document.querySelector('#no-wishes');
const reader = document.querySelector('#paper-reader');
const nav = reader.querySelector('.paper-nav');
const [previousButton, nextButton] = nav.querySelectorAll('button');
const count = nav.querySelector('span');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (n, low, high) => Math.min(high, Math.max(low,n));
const floor = {width: 0, height: 0};
let floorFrame = 0;
let lastFrame = 0;
let active = null;
let progress = 0;
let animation = 0;
let closing = false;
let papers = [];
let columns = 0;
// The open note and, flat to its right, the rest. `position` slides along the row.
let sheets = [];
let current = 0, position = 0, slide = 0, pitch = 0;

function paintFold(value) {
  progress = value;
  const {object, face, ink} = sheets[current];
  const frame = Math.round(23 * value);
  face.style.backgroundPosition = (frame % 6 * 20) + '% ' + (Math.floor(frame / 6) * 100 / 3) + '%';
  const rest = 1 - value;
  object.style.transform = 'translate('+active.dx*rest+'px,'+active.dy*rest+'px) rotate('+active.angle*rest+'deg) scale('+(1-rest*(1-active.scale))+')';
  ink.style.opacity = clamp((value-.78)/.22,0,1);
  reader.style.setProperty('--veil', Math.min(1,value*2));
  // The other notes slide in as this one finishes unfolding, and leave before it crumples.
  const others = clamp((value-.6)/.4,0,1);
  nav.style.opacity = others;
  paintRow(others);
}

function paintRow(others = 1) {
  sheets.forEach(({object, ink}, index) => {
    const away = index - position, near = Math.min(1, Math.abs(away));
    object.style.visibility = Math.abs(away) > 2.5 ? 'hidden' : '';
    object.style.zIndex = index === current ? 1 : 0;
    if (index === current && others < 1) { object.style.opacity = ''; return; }
    const x = away * pitch + Math.sign(away) * (1-others) * 70;
    object.style.transform = 'translate('+x+'px) scale('+(1-.12*near)+')';
    // Only the writing fades: the paper stays solid, so the page doesn't show through.
    object.style.opacity = index === current ? 1 : others;
    ink.style.opacity = 1-.5*near;
  });
}

function animateFold(target) {
  cancelAnimationFrame(animation);
  const from = progress, started = performance.now();
  const duration = reduced.matches ? 0 : Math.abs(target-from) * (target ? 720 : 490);
  function tick(now) {
    const t = duration ? clamp((now-started)/duration,0,1) : 1;
    paintFold(from + (target-from) * t*t*(3-2*t));
    if (t < 1) animation = requestAnimationFrame(tick);
    else if (target === 0) {
      const origin = sheets[current].paper.button;
      reader.close();
      active = null;
      closing = false;
      clearSheets();
      origin.focus({preventScroll:true});
    }
  }
  tick(started);
}

function clearSheets() {
  cancelAnimationFrame(slide);
  for (const {object} of sheets) object.remove();
  sheets = [];
}

function buildSheet(paper) {
  const make = (tag, className) => Object.assign(document.createElement(tag), {className});
  const object = make('div','paper-object'), face = make('div','paper-face paper-sprite'), ink = make('div','paper-ink');
  const title = document.createElement('h2'), message = make('p','paper-text');
  face.setAttribute('aria-hidden','true');
  title.textContent = 'For ' + paper.name;
  message.textContent = typeof paper.wish === 'string' ? paper.wish : paper.wish.text;
  ink.append(title, message);
  object.append(face, ink);
  reader.insertBefore(object, nav);
  return {paper, object, face, ink, message};
}

// Measured once the dialog is open: an SVG has no bounds before it is laid out.
function drawSignature({paper:{wish}, message}) {
  if (!wish.signature) return;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('aria-label','Signature');
  svg.setAttribute('fill','none');
  svg.setAttribute('stroke','currentColor');
  svg.setAttribute('stroke-width','2.5');
  svg.setAttribute('stroke-linecap','round');
  for (const d of wish.signature) {
    const path = document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',d);
    svg.append(path);
  }
  message.append(svg);
  const {x,y,width,height} = svg.getBBox();
  svg.setAttribute('viewBox',[x-6,y-6,width+12,height+12].join(' '));
}

// Where the current note's own paper ball lies, relative to the middle of the screen.
function aim() {
  const {object, paper} = sheets[current];
  const ball = paper.button.getBoundingClientRect();
  active = {angle:paper.angle, scale:ball.width/object.offsetWidth,
    dx:ball.left+ball.width/2-reader.clientWidth/2,
    dy:ball.top+ball.height/2-reader.clientHeight/2};
}

function measureRow() { pitch = sheets[0].object.offsetWidth * .7; }

function markCurrent() {
  sheets.forEach(({object, message}, index) => {
    object.setAttribute('aria-hidden', index !== current);
    message.tabIndex = index === current ? 0 : -1;
  });
  previousButton.setAttribute('aria-disabled', current === 0);
  nextButton.setAttribute('aria-disabled', current === sheets.length-1);
  count.textContent = (current+1) + ' / ' + sheets.length;
  reader.setAttribute('aria-label', 'Wish ' + (current+1) + ' of ' + sheets.length + ' for ' + sheets[current].paper.name);
}

function openPaper(paper) {
  if (active) return;
  // The note you picked comes first; every other one waits to its right.
  sheets = [paper, ...papers.filter(other => other !== paper)].map(buildSheet);
  current = position = 0;
  nav.hidden = sheets.length < 2;
  reader.showModal();
  sheets.forEach(drawSignature);
  measureRow();
  markCurrent();
  aim();
  paintFold(0);
  animateFold(1);
}

// Slides along the row to a note; the papers stay flat.
function goTo(index) {
  if (!active || closing || progress < 1) return;
  current = clamp(index, 0, sheets.length-1);
  markCurrent();
  sheets[current].message.scrollTop = 0;
  cancelAnimationFrame(slide);
  const from = position, started = performance.now(), duration = reduced.matches ? 0 : 460;
  const tick = now => {
    const t = duration ? clamp((now-started)/duration,0,1) : 1;
    position = from + (current-from) * (1-(1-t)**4);
    paintRow();
    if (t < 1) slide = requestAnimationFrame(tick);
  };
  tick(started);
}

function closePaper() {
  if (!active || closing) return;
  closing = true;
  cancelAnimationFrame(slide);
  position = current;
  // Crumple back into the ball that belongs to the note being read.
  aim();
  animateFold(0);
}
reader.querySelector('.paper-close').onclick = closePaper;
previousButton.onclick = () => goTo(current-1);
nextButton.onclick = () => goTo(current+1);
reader.addEventListener('cancel',event => { event.preventDefault(); closePaper(); });
reader.addEventListener('keydown',event => {
  const step = {ArrowLeft:-1, ArrowRight:1}[event.key];
  if (!step) return;
  event.preventDefault();
  goTo(current+step);
});

// A finger drags the row; a mouse clicks the note it wants, leaving text selectable.
let swipe = null, swiped = false;
reader.addEventListener('pointerdown',event => {
  swiped = false;
  if (event.pointerType === 'mouse' || !event.isPrimary || progress < 1 || closing || sheets.length < 2 || event.target.closest('button')) return;
  cancelAnimationFrame(slide);
  swipe = {id:event.pointerId, x:event.clientX, from:position, last:event.clientX, time:performance.now(), speed:0};
});
reader.addEventListener('pointermove',event => {
  if (swipe?.id !== event.pointerId) return;
  const dx = event.clientX - swipe.x, now = performance.now();
  if (!swiped && Math.abs(dx) < 6) return;
  if (!swiped) { swiped = true; reader.setPointerCapture(event.pointerId); }
  swipe.speed = (event.clientX - swipe.last) / Math.max(1, now - swipe.time);
  swipe.last = event.clientX;
  swipe.time = now;
  const wanted = swipe.from - dx/pitch, held = clamp(wanted, 0, sheets.length-1);
  position = held + (wanted-held) * .3; // the ends of the row resist
  paintRow();
});
const endSwipe = event => {
  if (swipe?.id !== event.pointerId) return;
  const {speed} = swipe;
  swipe = null;
  if (progress < 1 || closing) return;
  const flick = event.type === 'pointerup' && Math.abs(speed) > .3 ? -Math.sign(speed) : 0;
  goTo(flick ? clamp(Math.round(position + flick*.5), current-1, current+1) : Math.round(position));
};
reader.addEventListener('pointerup',endSwipe);
reader.addEventListener('pointercancel',endSwipe);
reader.addEventListener('click',event => {
  if (swiped || event.target.closest('button')) { swiped = false; return; }
  if (!sheets.length) return;
  const across = (event.clientX - reader.clientWidth/2) / pitch, step = Math.round(across);
  const down = Math.abs(event.clientY - reader.clientHeight/2) / sheets[0].object.offsetHeight;
  if (step && sheets[current+step] && Math.abs(across-step) < .46 && down < .42) goTo(current+step);
  else if (event.target === reader) closePaper();
});
// One sideways trackpad gesture moves one note. Nothing scrolls the page behind the reader.
let quiet = 0, travel = 0;
reader.addEventListener('wheel',event => {
  event.stopPropagation();
  if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) {
    const text = event.target.closest('.paper-text');
    if (!text || text.scrollHeight <= text.clientHeight) event.preventDefault();
    return;
  }
  event.preventDefault();
  clearTimeout(quiet);
  quiet = setTimeout(() => { travel = 0; }, 140);
  if (travel === Infinity) return;
  travel += event.deltaX;
  if (Math.abs(travel) < 24) return;
  goTo(current + Math.sign(travel));
  travel = Infinity;
}, {passive:false});
addEventListener('resize',() => {
  if (!active || progress < 1) return;
  measureRow();
  paintRow();
});

function paintPapers() {
  for (const paper of papers) {
    const {button, x, y, radius, angle, held} = paper;
    button.style.transform = 'translate('+(x-radius)+'px,'+(y-radius)+'px)';
    button.style.setProperty('--angle',angle+'deg');
    button.style.zIndex = held ? '1002' : String(Math.round(y/floor.height*1000));
  }
}

function stopFloor() {
  cancelAnimationFrame(floorFrame);
  floorFrame = 0;
  for (const paper of papers) paper.vx = paper.vy = 0;
}

function wakeFloor() {
  if (floorFrame || reduced.matches || active) return;
  lastFrame = performance.now();
  function tick(now) {
    floorFrame = 0;
    if (reduced.matches || active) { stopFloor(); return; }
    advanceFloor(papers, floor, clamp(now-lastFrame, 0, 32));
    lastFrame = now;
    paintPapers();
    if (papers.some(paper => paper.vx || paper.vy)) floorFrame = requestAnimationFrame(tick);
  }
  floorFrame = requestAnimationFrame(tick);
}

function paperButton(name, text, index) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'paper-ball';
  button.setAttribute('aria-label','Unfold wish '+(index+1)+' for '+name);
  button.setAttribute('aria-haspopup','dialog');
  const offsetX = .18 + Math.random() * .64;
  const offsetY = .08 + Math.random() * .84;
  const paper = {button, x:0, y:0, vx:0, vy:0, angle:Math.random()*240-120, radius:34, held:false, scatter, name, wish:text};
  let drag = null, moved = false;
  button.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    moved = false;
    drag = {id:event.pointerId, px:event.clientX, py:event.clientY, startX:paper.x, startY:paper.y,
      previous:performance.now(), vx:0, vy:0};
    paper.held = true;
    paper.vx = paper.vy = 0;
    button.setPointerCapture(event.pointerId);
    button.classList.add('held');
    paintPapers();
  };
  button.onpointermove = event => {
    if (!drag || event.pointerId!==drag.id) return;
    const dx=event.clientX-drag.px, dy=event.clientY-drag.py;
    if (!moved && Math.hypot(dx,dy)<4) return;
    moved = true;
    const now = performance.now();
    const x = clamp(drag.startX+dx, paper.radius, floor.width-paper.radius);
    const y = clamp(drag.startY+dy, paper.radius, floor.height-paper.radius);
    const speed = dragAcrossFloor(paper, papers, floor, x, y, Math.max(8,now-drag.previous), !reduced.matches);
    Object.assign(drag, speed, {previous:now});
    paintPapers();
    wakeFloor();
  };
  function release(event) {
    if (!drag || drag.id!==event.pointerId) return;
    if (event.type==='pointerup' && moved && !reduced.matches && performance.now()-drag.previous < 90) {
      paper.vx = drag.vx;
      paper.vy = drag.vy;
    }
    paper.held = false;
    drag = null;
    button.classList.remove('held');
    paintPapers();
    wakeFloor();
  }
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=release;
  button.onclick = event => {
    if (moved && event.detail!==0) { moved=false; return; }
    stopFloor();
    openPaper(paper);
  };
  function scatter(slot, rows) {
    const u = (slot % columns + offsetX) / columns;
    const v = (Math.floor(slot / columns) + offsetY) / rows;
    const diameter = (58 + 22*v + 8*offsetX) * 1.2;
    paper.radius = diameter/2;
    paper.x = paper.radius + u*(floor.width-diameter);
    paper.y = paper.radius + v*(floor.height-diameter);
    button.style.setProperty('--diameter', diameter + 'px');
  }
  return paper;
}

function layoutFloor() {
  if (!papers.length || !pile.clientWidth) return;
  const capacity = Math.max(1, Math.floor(pile.clientWidth / 125));
  const nextColumns = Math.min(capacity, Math.ceil(Math.sqrt(papers.length * pile.clientWidth / 264)));
  // The floor fills the rest of the full-height section, growing past it only for a big pile.
  const set = pile.style.height;
  pile.style.height = '';
  const room = pile.clientHeight;
  pile.style.height = set;
  const oldWidth = floor.width, oldHeight = floor.height;
  floor.width = pile.clientWidth;
  if (columns === nextColumns) {
    floor.height = Math.max(245, Math.ceil(papers.length / columns)*125, room);
    if (oldWidth !== floor.width || oldHeight !== floor.height) {
      pile.style.height = floor.height + 'px';
      for (const paper of papers) { paper.x *= floor.width / oldWidth; paper.y *= floor.height / oldHeight; }
      resolveContacts(papers, floor, false);
      paintPapers();
    }
    return;
  }
  columns = nextColumns;
  const rows = Math.ceil(papers.length / columns);
  floor.height = Math.max(245, rows*125, room);
  pile.style.height = floor.height + 'px';
  // Shuffle empty spots too, so a partial row doesn't collect in one corner.
  const slots = Array.from({length: rows * columns}, (_, i) => i);
  for (let i=slots.length-1; i>0; i--) {
    const j = Math.floor(Math.random()*(i+1));
    [slots[i], slots[j]] = [slots[j], slots[i]];
  }
  stopFloor();
  papers.forEach((paper, i) => paper.scatter(slots[i], rows));
  resolveContacts(papers, floor, false);
  paintPapers();
}

export function clearWishes() {
  cancelAnimationFrame(animation);
  stopFloor();
  if (reader.open) reader.close();
  active=null;closing=false;progress=0;swipe=null;
  clearSheets();
  papers = [];
  columns = 0;
  pile.style.height = '';
  pile.replaceChildren();
}

export function showWishes(name, wishes) {
  empty.hidden = wishes.length > 0;
  papers = wishes.map((text,index) => paperButton(name,text,index));
  // Keep keyboard navigation in message order while shuffling the floor positions.
  pile.replaceChildren(...papers.map(paper => paper.button));
  columns = 0;
  layoutFloor();
}

new ResizeObserver(layoutFloor).observe(pile);
// The floor's height follows the screen's, which the pile's own size doesn't report.
addEventListener('resize', layoutFloor);
