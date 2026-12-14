// The sprite uses the MIT-licensed Houdini simulation by nagasawa (ITEM Inc.).
// Source: github.com/item-develop/paper-crumple-demo. See paper-license.txt.
import { advanceFloor, dragAcrossFloor, resolveContacts } from './paper-physics.js';

const pile = document.querySelector('#paper-pile');
const empty = document.querySelector('#no-wishes');
const reader = document.querySelector('#paper-reader');
const object = reader.querySelector('.paper-object');
const face = reader.querySelector('.paper-face');
const ink = reader.querySelector('.paper-ink');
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


function paintFold(value) {
  progress = value;
  const frame = Math.round(23 * value);
  face.style.backgroundPosition = (frame % 6 * 20) + '% ' + (Math.floor(frame / 6) * 100 / 3) + '%';
  const rest = 1 - value;
  object.style.transform = 'translate('+active.dx*rest+'px,'+active.dy*rest+'px) rotate('+active.angle*rest+'deg) scale('+(1-rest*(1-active.scale))+')';
  ink.style.opacity = clamp((value-.78)/.22,0,1);
  reader.style.setProperty('--veil', Math.min(1,value*2));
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
      const origin = active.button;
      reader.close();
      active = null;
      closing = false;
      document.querySelector('#paper-text').textContent = '';
      origin.focus({preventScroll:true});
    }
  }
  tick(started);
}

function openPaper(button, name, wish, angle) {
  if (active) return;
  const start = button.getBoundingClientRect();
  document.querySelector('#paper-to').textContent = 'For ' + name;
  const message = document.querySelector('#paper-text');
  message.textContent = typeof wish === 'string' ? wish : wish.text;
  document.querySelector('#paper-text').scrollTop = 0;
  object.style.transform = '';
  reader.showModal();
  if (wish.signature) {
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
  const end = object.getBoundingClientRect();
  active = {button,angle,scale:start.width/end.width,
    dx:start.left+start.width/2-end.left-end.width/2,
    dy:start.top+start.height/2-end.top-end.height/2};
  paintFold(0);
  animateFold(1);
}

function closePaper() {
  if (!active || closing) return;
  closing = true;
  animateFold(0);
}
reader.querySelector('.paper-close').onclick = closePaper;
reader.addEventListener('cancel',event => { event.preventDefault(); closePaper(); });
reader.addEventListener('click',event => { if (event.target === reader) closePaper(); });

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
  const paper = {button, x:0, y:0, vx:0, vy:0, angle:Math.random()*240-120, radius:34, held:false, scatter};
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
    openPaper(button,name,text,paper.angle);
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
  active=null;closing=false;progress=0;
  document.querySelector('#paper-text').textContent='';
  document.querySelector('#paper-to').textContent='';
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
