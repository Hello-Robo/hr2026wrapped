import { createIntro } from './intro.js';
import { splitGlyphs, glitchIn, glitchOnView } from './glitch.js';
import landRows from './land.js';
import { loadMap, drawDetail } from './detail-map.js';

import { people } from './team.js';
import { createWheel } from './wheel.js';
import { showWishes, clearWishes } from './wishes.js';
import { renderStory } from './story.js';
import { createPager } from './pager.js';
const $ = selector => document.querySelector(selector);
const stage = $('#stage'), sphere = $('#sphere'), canvas = $('canvas');
const ctx = canvas.getContext('2d');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const rad = Math.PI / 180, tau = 2 * Math.PI;
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
const worldView = { lon: -16, lat: 23 };
let longitude = worldView.lon, latitude = worldView.lat, size, width, height, dpr;
let flightProgress = 0, fly = 0, mapReady = false;
// Behind panel 01 on wide screens the globe sits large and to the right of the
// title; heroShift eases it there (1) from the centred password-screen globe (0).
let heroShift = 0, shiftFrame = 0;
const wideHero = () => document.body.dataset.screen === 'stage' && innerWidth > 760;
function shiftGlobe(instant) {
  cancelAnimationFrame(shiftFrame);
  const from = heroShift, to = wideHero() ? 1 : 0, started = performance.now();
  if (instant || from === to || reduced.matches) { heroShift = to; shiftFrame = 0; queue(); return; }
  const step = now => {
    const t = Math.min(1, (now - started) / 1100), eased = 1 - (1 - t) ** 3;
    heroShift = from + (to - from) * eased;
    drawNow(now);
    shiftFrame = t < 1 ? requestAnimationFrame(step) : 0;
  };
  shiftFrame = requestAnimationFrame(step);
}

function projectionRadius() {
  const globeRadius = size * .405 + (Math.min(height * .4, width * .23) - size * .405) * heroShift;
  // At arrival the longest viewport edge covers about 230 km around the city.
  const regionalRadius = mapReady
    ? Math.max(width,height) / (2 * Math.sin(1.04 * rad))
    : size * .85;
  return globeRadius * (regionalRadius / globeRadius) ** flightProgress;
}
let frame = 0, glide = 0;
function vector(lon,lat){
  return [Math.cos(lat*rad)*Math.sin(lon*rad),Math.sin(lat*rad),Math.cos(lat*rad)*Math.cos(lon*rad)];
}
const land = landRows.flatMap(([count,indices],row) => indices.map(i => vector((i+.5)*360/count-180,row-89.5)));
const grid = [];
for(let lon=-180;lon<180;lon+=20){
  grid.push(Array.from({length:91},(_,i)=>vector(lon,i*2-90)));
}
for(let lat=-80;lat<=80;lat+=20){
  grid.push(Array.from({length:181},(_,i)=>vector(i*2-180,lat)));
}
let clockTimer;
function showClock(person) {
  clearInterval(clockTimer);
  const zone = person.timeZone;
  if (!zone) { $('#local-time').textContent = 'To be added'; return; }
  const tick = () => {
    $('#local-time').textContent = new Date().toLocaleTimeString('en-GB', {timeZone: zone, hour: '2-digit', minute: '2-digit'});
  };
  tick();
  clockTimer = setInterval(tick, 15000);
}
// The teammate who lives nearest, by great-circle distance between home cities.
function closestTeammate(person) {
  const rad = Math.PI / 180;
  const distance = (a, b) => {
    const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
    return 2 * Math.asin(Math.sqrt(h));
  };
  let best = null, bestDistance = Infinity;
  for (const mate of people) {
    if (mate.id === person.id || mate.lat == null || mate.lon == null) continue;
    const d = distance(person, mate);
    if (d < bestDistance) { best = mate; bestDistance = d; }
  }
  return best;
}
function showProfile(person) {
  $('.story-name').textContent = person.name;
  $('#location').textContent = person.city + ', ' + person.country;
  showClock(person);
  $('#closest-teammate').textContent = closestTeammate(person)?.name ?? 'To be added';
  setPortrait($('.profile-photo'), person);
  renderStory($('#story'), person, people, setPortrait);
  showWishes(person.name, receivedWishes);
  // Each panel and section glitches its type in as it scrolls into view:
  // the number chip first, then the title and subtitle, then stats and lists.
  glitchOnView(document.querySelectorAll('#workspace :is(.story-panel, .story-section)'), [
    {selector: '.story-num', start: 0, spread: 150},
    {selector: ':is(h1, h2, .story-lead)', start: 80, spread: 430},
    {selector: ':is(.story-year-label, .story-facts dt, .story-facts dd, .story-list li:not(:has(> *)), .story-list li > *, .closing-intro, .story-quote, p.story-pending, #no-wishes p)', start: 320, spread: 450},
  ]);
}
const markers = $('#markers');
const marks = people.map((person, index) => {
  const pin = document.createElement('button');
  pin.className = 'pin';
  pin.setAttribute('aria-label', 'Open '+person.name+'’s profile in ' + person.city);
  pin.style.setProperty('--delay', (-index * .42) + 's');
  markers.append(pin);
  const neighbors = people.filter(p => p.lat === person.lat && p.lon === person.lon);
  const slot = neighbors.findIndex(p => p.id === person.id) - (neighbors.length - 1) / 2;
  return { person, pin, point: vector(person.lon, person.lat), offset: slot * 20, x: 0, y: 0 };
});

markers.addEventListener('click', event => {
  let selected = marks.find(mark => mark.pin === event.target);
  if (!selected) return;
  // Nearby cities share touch space. Pick the nearest visible dot for pointer clicks.
  if (event.detail > 0) {
    const bounds = markers.getBoundingClientRect();
    const x = event.clientX - bounds.left, y = event.clientY - bounds.top;
    let nearest = Infinity;
    for (const mark of marks) {
      if (mark.pin.hidden) continue;
      const distance = Math.hypot(mark.x - x, mark.y - y);
      if (distance < nearest) {
        nearest = distance;
        selected = mark;
      }
    }
  }
  cancelAnimationFrame(glide);
  if (selected.person.id === unlocked) $('#employee').focus();
  else location.hash = selected.person.id;
});
function render(){
  frame=0;
  if (stage.hidden || !size) return;
  const A=longitude*rad,B=latitude*rad;
  const sinA=Math.sin(A),cosA=Math.cos(A),sinB=Math.sin(B),cosB=Math.cos(B);
  const radius = projectionRadius(), cx = width/2 + width * .145 * heroShift * (1 - flightProgress), cy = height/2;
  const detail = mapReady ? clamp((radius/Math.max(width,height) - .85)/.7, 0, 1) : 0;
  function project([x,y,z]){
    const depth=x*sinA+z*cosA;
    return [x*cosA-z*sinA,depth*sinB-y*cosB,depth*cosB+y*sinB];
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.clearRect(0,0,width,height);
  if (detail < 1) {
    ctx.save();
    ctx.beginPath();ctx.arc(cx,cy,radius,0,tau);ctx.clip();
    const light=ctx.createRadialGradient(cx-radius*.36,cy-radius*.52,0,cx-radius*.22,cy-radius*.22,radius*1.28);
    light.addColorStop(0,'#fff');light.addColorStop(.64,'#f1f1f1');light.addColorStop(.85,'#e6e6e6');light.addColorStop(1,'#d6d6d6');
    ctx.fillStyle=light;ctx.fillRect(cx-radius,cy-radius,radius*2,radius*2);
    ctx.strokeStyle='rgba(50,50,50,.12)';ctx.lineWidth=.72;ctx.beginPath();
    for(const line of grid){
      let visible=false;
      for(const point of line){
        const [x,y,z]=project(point);
        if(z<0){visible=false;continue}
        if(visible)ctx.lineTo(cx+x*radius,cy+y*radius);
        else ctx.moveTo(cx+x*radius,cy+y*radius);
        visible=true;
      }
    }
    ctx.stroke();ctx.fillStyle='#373737';
    const dot=radius*.00655;
    // Each dot is filled on its own: one small convex shape rasterises on a fast
    // path, while ~12k rotated ellipses in a single path took hundreds of ms a frame.
    for(const point of land){
      const [x,y,z]=project(point);if(z<.008)continue;
      const px=cx+x*radius,py=cy+y*radius;
      if(px < -dot || py < -dot || px > width+dot || py > height+dot) continue;
      ctx.beginPath();ctx.ellipse(px,py,dot*Math.max(.15,z),dot,Math.atan2(y,x),0,tau);ctx.fill();
    }
    ctx.restore();
  }
  drawDetail(ctx,{radius,cx,cy,sinA,cosA,sinB,cosB},detail);
  for (const mark of marks) {
    const [x, y, z] = project(mark.point);
    mark.x = cx + x * radius + mark.offset;
    mark.y = cy + y * radius;
    mark.pin.hidden = z <= .025 || mark.x < 0 || mark.x > width || mark.y < 0 || mark.y > height;
    if (mark.pin.hidden) continue;
    mark.pin.style.left = mark.x + 'px';
    mark.pin.style.top = mark.y + 'px';
  }
}
function queue(){if(!frame)frame=requestAnimationFrame(render)}
// Animation loops draw in the same frame they update, at most once per frame,
// instead of queueing the draw a frame late.
let drawnAt = -1;
function drawNow(now){if(now===drawnAt)return;drawnAt=now;cancelAnimationFrame(frame);frame=0;render()}
function measure() {
  const w = stage.clientWidth, h = stage.clientHeight;
  const density = Math.min(2, devicePixelRatio || 1);
  if (w === width && h === height && density === dpr) return;
  width = w;
  height = h;
  size = Math.min(width * .9, height * .76);
  dpr = density;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  if (heroShift !== (wideHero() ? 1 : 0) && !shiftFrame) heroShift = wideHero() ? 1 : 0;
  // Resizing clears the bitmap. Repaint before the browser presents this frame.
  cancelAnimationFrame(frame);
  render();
}
new ResizeObserver(measure).observe(stage);
let drag;
sphere.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0)return;
  cancelAnimationFrame(fly);cancelAnimationFrame(glide);sphere.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,t:performance.now(),v:0};
};
sphere.onpointermove=e=>{
  if(!drag||!e.isPrimary)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y,now=performance.now();
  const degreesPerPixel = 1 / (rad * projectionRadius());
  const dlon = -dx * degreesPerPixel / Math.max(.15,Math.cos(latitude*rad));
  longitude += dlon;
  latitude=clamp(latitude+dy*degreesPerPixel,-88,88);
  drag={x:e.clientX,y:e.clientY,t:now,v:clamp(dlon/Math.max(7,now-drag.t),-.35,.35)};queue();
};
function endDrag(e){
  if(!drag||!e.isPrimary)return;
  let speed=drag.v,prev=performance.now();const elapsed=prev-drag.t;drag=null;
  if(e.type!=='pointerup'||elapsed>70||reduced.matches)return;
  function coast(now){const dt=Math.min(35,now-prev);prev=now;speed*=Math.exp(-dt/110);longitude+=speed*dt;queue();if(Math.abs(speed)>.003)glide=requestAnimationFrame(coast)}
  glide=requestAnimationFrame(coast);
}
sphere.onpointerup=sphere.onpointercancel=endDrag;
sphere.onkeydown=e=>{
  const turns={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,10],ArrowDown:[0,-10]};
  if(!turns[e.key])return;e.preventDefault();cancelAnimationFrame(fly);cancelAnimationFrame(glide);
  const step = size / (2 * projectionRadius());
  longitude+=turns[e.key][0]*step;latitude=clamp(latitude+turns[e.key][1]*step,-88,88);queue();
};

// Each teammate's own photo; a plain grey circle until they have one.
function setPortrait(element, person) {
  element.style.backgroundImage = person.portrait ? 'url("./'+person.portrait+'")' : '';
}

const intro = createIntro($('#intro'));

// The home screen's type glitches in each time the team screen appears.
const homeGlyphs = [$('.home-title'), $('header .credit')].flatMap(el => [...splitGlyphs(el, 'glyph', true)]);
let homeGlitches = [];
function glitchHome() {
  homeGlitches.forEach(animation => animation.cancel());
  homeGlitches = reduced.matches ? [] : homeGlyphs.map(letter => glitchIn(letter, Math.random() * 430));
}
const wheel = createWheel($('#team'), people, setPortrait);
createPager(() => document.body.dataset.screen === 'stage');

// The fixed back button takes on the colour of whatever is behind it:
// black on the archetype section, orange on the year cards and the closing disc.
const back = $('.story-back');
let backFrame = 0;
function syncBack() {
  backFrame = 0;
  if (document.body.dataset.screen !== 'stage') return;
  const box = back.getBoundingClientRect();
  const under = document.elementsFromPoint(box.left + box.width / 2, box.top + box.height / 2).find(node => !back.contains(node));
  const tone = under?.closest('.story-archetype') ? 'dark'
    : under?.closest('.closing-disc, .story-year') ? 'orange' : '';
  if (back.dataset.tone !== tone) back.dataset.tone = tone;
}
const queueBack = () => { if (!backFrame) backFrame = requestAnimationFrame(syncBack); };
addEventListener('scroll', queueBack, {passive: true});
addEventListener('resize', queueBack);
document.addEventListener('transitionend', event => { if (event.target.classList?.contains('closing-disc')) queueBack(); });

let unlocked = null, receivedWishes = [], recipient = null, wishId;
let navigation = 0;
let rotationTimer;

// The globe drifts on the password screen and behind panel 01, until it flies to the city.
let zoomed = false;
function syncGateRotation() {
  cancelAnimationFrame(rotationTimer);
  rotationTimer = 0;
  const screen = document.body.dataset.screen;
  const drifting = screen === 'gate' || (screen === 'stage' && !zoomed);
  if (!drifting || reduced.matches || document.hidden) return;

  // Drift every frame rather than on a 24fps timer, so the turn is smooth.
  const degreesPerSecond = 2;
  let previous = performance.now();
  const turn = now => {
    const elapsed = Math.min(now - previous, 150) / 1000;
    previous = now;
    longitude = (longitude + degreesPerSecond * elapsed + 180) % 360 - 180;
    drawNow(now);
    rotationTimer = requestAnimationFrame(turn);
  };
  rotationTimer = requestAnimationFrame(turn);
}

reduced.addEventListener('change', syncGateRotation);
document.addEventListener('visibilitychange', syncGateRotation);

// Fly into the person's city (inward) or back out to the whole globe.
function flyTo(person, inward) {
  if (zoomed === inward) return;
  zoomed = inward;
  cancelAnimationFrame(fly);
  cancelAnimationFrame(glide);
  syncGateRotation();
  const startLon = longitude, startLat = latitude, startZoom = flightProgress;
  const endLat = inward ? person.lat : clamp(person.lat, -25, 25);
  const distance = inward ? ((person.lon - startLon + 540) % 360) - 180 : 0;
  const duration = (inward ? 2350 : 1500) * Math.max(.35, inward ? 1 - startZoom : startZoom);
  const started = performance.now();
  measure();
  function move(now) {
    const t = reduced.matches ? 1 : clamp((now - started) / duration, 0, 1);
    const travel = Math.min(1, inward ? t/.68 : t);
    const turn = travel*travel*(3-2*travel);
    longitude = startLon + distance * turn;
    latitude = startLat + (endLat - startLat) * turn;
    const approach = inward ? clamp((t-.18)/.82,0,1) : t;
    const eased = approach*approach*(3-2*approach);
    flightProgress = startZoom + ((inward ? 1 : 0) - startZoom) * eased;
    drawNow(now);
    if (t < 1) fly = requestAnimationFrame(move);
  }
  move(performance.now());
}
// Panel 02 brings the city in; scrolling back up to panel 01 returns to the globe.
new IntersectionObserver(([entry]) => {
  if (document.body.dataset.screen !== 'stage' || !recipient) return;
  if (entry.isIntersecting) flyTo(recipient, true);
  else if (entry.boundingClientRect.top > 0) flyTo(recipient, false);
}, {threshold: .35}).observe($('#story-world'));

function showRoute() {
  navigation++;
  cancelAnimationFrame(fly);
  cancelAnimationFrame(glide);
  clearWishes();
  const [id, target] = location.hash.slice(1).split('/');
  recipient = people.find(person => person.id === id);
  let screen = recipient ? 'gate' : (id ? 'team' : 'intro');
  if (recipient && target === 'wish') screen = 'compose';
  if (recipient && target === 'globe' && unlocked === id) screen = 'stage';
  if (recipient && target === 'globe' && unlocked !== id) history.replaceState(null,'','#'+id);
  if (screen !== 'stage') {
    clearInterval(clockTimer);
    unlocked = null;
    receivedWishes = [];
    $('#password').value = '';
  }
  const hasMap = screen === 'gate' || screen === 'stage';
  const previousScreen = document.body.dataset.screen;
  $('#team').hidden = screen !== 'team';
  $('#compose').hidden = screen !== 'compose';
  $('#gate').hidden = !hasMap;
  $('#gate').inert = screen !== 'gate';
  $('#workspace').hidden = !hasMap;
  $('#workspace').inert = screen !== 'stage';
  document.body.dataset.screen = screen;
  shiftGlobe(previousScreen !== 'gate' && previousScreen !== 'stage');
  syncGateRotation();
  document.title = (recipient ? recipient.name + ' · ' : '') + 'Hello Robo Wrapped 2026';
  if (screen === 'intro') { intro.play(); return; }
  if (screen === 'team') {
    wheel.resume();
    if (previousScreen === 'intro' && !$('#intro').hidden) {
      const portrait = $('#cards a[tabindex="0"]');
      intro.leave(portrait, glitchHome);
    } else {
      intro.hide();
      if (previousScreen !== 'team') glitchHome();
    }
    return;
  }
  intro.hide();
  wheel.park(recipient.id);
  for (const a of document.querySelectorAll('.member-link')) a.href = '#'+id;
  if (screen === 'gate') {
    longitude = worldView.lon;
    latitude = worldView.lat;
    flightProgress = 0;
    zoomed = false;
    measure();
    queue();
    $('#gate-title').textContent = 'Welcome ' + recipient.name;
    $('#password-form').reset();
    $('#password-form button').disabled = false;
    $('#password-feedback').textContent = '';
    $('#wish-link').href = '#'+id+'/wish';
    $('#note-title').textContent = 'Leave a wish for next year for ' + recipient.name;
    loadMap().then(() => { mapReady = true; queue(); }).catch(() => {});
    $('#password').focus({preventScroll:true});
  } else if (screen === 'compose') {
    wishId = crypto.randomUUID();
    $('#wish-title').textContent = 'For '+recipient.name;
    $('#wish-form').reset();
    $('#wish-form').hidden = false;
    $('#wish-form button').disabled = false;
    $('#sent').hidden = true;
    $('#wish-feedback').textContent = '';
    $('#wish').focus({preventScroll:true});
  } else {
    showProfile(recipient);
    document.title = recipient.name + ' Robo Wrapped 2026';
    zoomed = false;
    syncGateRotation();
    $('#employee').focus({preventScroll:true});
  }
  window.scrollTo(0,0);
}

async function send(action, data) {
  const response = await fetch('/api/'+recipient.id+'/'+action,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Please try again.');
  return result;
}

$('#password-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const version = navigation, person = recipient;
  const button = $('#password-form button');
  if (button.disabled) return;
  button.disabled = true;
  $('#password-feedback').textContent = 'Opening…';
  try {
    const result = await send('unlock',{password:$('#password').value});
    if (navigation !== version) return;
    unlocked = person.id;
    receivedWishes = result.wishes;
    $('#password').value = '';
    location.hash = person.id+'/globe';
  } catch (error) {
    if (navigation !== version) return;
    $('#password-feedback').textContent = error.message;
    $('#password').select();
  } finally { if (navigation===version) button.disabled = false; }
});

$('#wish-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const version = navigation, button = $('#wish-form button');
  if (button.disabled) return;
  const text = $('#wish').value.trim();
  if (!text) { $('#wish-feedback').textContent = 'Write a message first.'; return; }
  button.disabled = true;
  $('#wish-feedback').textContent = 'Sending…';
  try {
    await send('wish',{id:wishId,text});
    if (navigation !== version) return;
    $('#wish-form').hidden = true;
    $('#sent-copy').textContent = recipient.name+' can read your note in their Wrapped.';
    $('#sent').hidden = false;
    $('#sent a').focus();
  } catch (error) {
    if (navigation===version) $('#wish-feedback').textContent = error.message;
  } finally { if (navigation===version) button.disabled = false; }
});

// Picking yourself on the wheel dives into the password screen: your avatar grows
// and fades while the wheel falls away and the gate settles in underneath.
window.addEventListener('hashchange', () => {
  const from = document.body.dataset.screen;
  const [id, target] = location.hash.slice(1).split('/');
  const between = (from === 'team' && id && !target) || (from === 'gate' && !id);
  if (!between || !document.startViewTransition || document.visibilityState !== 'visible' || matchMedia('(prefers-reduced-motion: reduce)').matches) return showRoute();
  const chosen = from === 'team' && [...document.querySelectorAll('#cards a')].find(a => a.getAttribute('href') === '#' + id);
  if (chosen) chosen.style.viewTransitionName = 'chosen-avatar';
  document.documentElement.dataset.flow = from === 'team' ? 'to-gate' : 'to-team';
  const transition = document.startViewTransition(showRoute);
  transition.ready.catch(() => {});
  transition.finished.finally(() => {
    if (chosen) chosen.style.viewTransitionName = '';
    delete document.documentElement.dataset.flow;
  });
});
showRoute();
