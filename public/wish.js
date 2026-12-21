const get = selector => document.querySelector(selector);
const form = get('form');
const note = get('textarea');
const sign = get('#sign');
const dialog = get('dialog');
const pad = get('#pad');
const save = get('#save');
const send = get('#send');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let pointer, path, previous;
let signatureReady = false;
let deliver, editing = false;
const back = get('#return');
const feedback = get('#feedback');
// The standalone preview has no recipient. Only the app supplies delivery.
if (window.parent !== window) {
  form.hidden = true;
  window.configureWish = options => {
    deliver = options.deliver;
    get('header').textContent = 'Dear ' + options.name;
    back.href = new URL(options.back, window.parent.location.href).href;
    back.setAttribute('aria-label', options.backLabel);
    back.hidden = false;
    form.hidden = false;
    if (options.wish) showSent(options.wish);
    if (options.error) {
      form.hidden = true;
      feedback.textContent = options.error;
      back.focus();
      return;
    }
    note.focus({preventScroll:true});
    window.closeToCard = card => animateCard(card, true);
    if (options.card) return animateCard(options.card);
  };
}

// Editing starts from the sent text and signature; either can be changed.
function showSent(wish) {
  editing = true;
  note.value = wish.text;
  send.firstChild.textContent = 'Save changes ';
  const signature = pad.cloneNode(false);
  signature.removeAttribute('id');
  for (const d of wish.signature) signature.append(stroke(d));
  sign.replaceChildren(signature);
  sign.setAttribute('aria-label','Sign the note again');
  signatureReady = true;
  validate();
  const {x,y,width,height} = signature.getBBox();
  signature.setAttribute('viewBox', [x-6,y-6,width+12,height+12].join(' '));
}
function stroke(d) {
  const line = document.createElementNS(pad.namespaceURI, 'path');
  line.setAttribute('d', d);
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', 'currentColor');
  line.setAttribute('stroke-width', '2.5');
  line.setAttribute('stroke-linecap', 'round');
  return line;
}

// The iframe fills the viewport, so the card and letter share coordinates.
async function animateCard(card, closing = false) {
  if (reduced.matches) return;
  if (closing) {
    if (form.hidden || form.inert) return;
    // Measure the resting sheet even if the user closed it during entry.
    for (const animation of document.getAnimations()) {
      if (animation.playState === 'running') animation.finish();
    }
  }
  const total = 715;
  const play = (element, frames, duration, delay, easing) => element.animate(frames, {
    duration: closing ? duration * .8 : duration,
    delay: closing ? (total - delay - duration) * .8 : delay, easing,
    direction: closing ? 'reverse' : 'normal', fill: closing ? 'both' : 'backwards'
  });
  const paper = form.getBoundingClientRect();
  const dx = card.left + card.width / 2 - paper.left - paper.width / 2;
  const dy = card.top + card.height / 2 - paper.top - paper.height / 2;
  const scale = card.width / form.offsetWidth;
  const inset = Math.max(0, (form.offsetHeight - card.height / scale) / 2);
  const phase = closing ? 'departing' : 'arriving';
  document.body.classList.add(phase);
  const fade = [{opacity:0}, {opacity:1}];
  const opacity = play(form, fade, 145, 0, 'ease-out');
  const motion = play(form, [
    {transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(0deg) scale(' + scale + ')',
     clipPath: 'inset(' + inset + 'px 0 round ' + 14 / scale + 'px)'},
    {transform: getComputedStyle(form).transform, clipPath: 'inset(0px 0 round 0px)'}
  ], 650, 65, 'cubic-bezier(.28,.7,.22,1)');
  for (const element of [get('header'), note, back, get('footer'), send, feedback]) {
    play(element, fade, 285, element === note ? 425 : 360, 'ease-out');
  }
  await Promise.all([motion.finished, opacity.finished]);
  if (!closing) document.body.classList.remove(phase);
}

function validate() {
  sign.hidden = !/[\p{L}\p{N}]/u.test(note.value);
  send.disabled = sign.hidden || !signatureReady;
}
note.oninput = validate;
validate();
sign.onclick = () => {
  pad.replaceChildren();
  save.disabled = true;
  dialog.showModal();
};
get('#cancel').onclick = () => dialog.close();
get('#clear').onclick = () => {
  pad.replaceChildren();
  save.disabled = true;
};
function position(event) {
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(pad.getScreenCTM().inverse());
  return [Math.max(0, Math.min(pad.clientWidth, point.x)), Math.max(0, Math.min(pad.clientHeight, point.y))];
}
pad.onpointerdown = event => {
  if (pointer != null || event.button !== 0) return;
  pointer = event.pointerId;
  pad.setPointerCapture(pointer);
  previous = position(event);
  path = stroke('M' + previous + 'l.1 0');
  pad.append(path);
};
pad.onpointermove = event => {
  if (pointer !== event.pointerId) return;
  const point = position(event);
  const middle = point.map((n,i) => (n + previous[i])/2);
  path.setAttribute('d', path.getAttribute('d') + 'Q' + previous + ' ' + middle);
  previous = point;
  if (path.getTotalLength() > 5) save.disabled = false;
};
pad.onlostpointercapture = () => { pointer = null; };
save.onclick = async () => {
  const signature = pad.cloneNode(true);
  signature.removeAttribute('id');
  const {x,y,width,height} = pad.getBBox();
  signature.setAttribute('viewBox', [x-6,y-6,width+12,height+12].join(' '));
  sign.replaceChildren(signature);
  sign.setAttribute('aria-label','Sign the note again');
  dialog.close();
  signatureReady = false;
  validate();
  if (!reduced.matches) {
    const strokes = [...signature.children];
    const lengths = strokes.map(stroke => stroke.getTotalLength());
    const total = lengths.reduce((sum, length) => sum + length, 0);
    let delay = 0;
    const animations = strokes.map((stroke, i) => {
      const length = lengths[i];
      const duration = 1500 * length / total;
      stroke.style.strokeDasharray = length;
      const animation = stroke.animate(
        [{strokeDashoffset:length}, {strokeDashoffset:0}],
        {duration, delay, fill:'both'}
      );
      delay += duration;
      return animation.finished;
    });
    await Promise.all(animations);
    if (!sign.contains(signature)) return;
  }
  signatureReady = true;
  validate();
};
// Each panel shows the same full-size note through a different window.
function foldLetter() {
  const sheet = form.querySelector('section');
  const scrollTop = note.scrollTop;
  for (const edge of ['top', 'bottom']) {
    const flap = document.createElement('div');
    flap.className = 'flap ' + edge;
    flap.setAttribute('aria-hidden', 'true');
    const front = document.createElement('div');
    front.className = 'front';
    const copy = sheet.cloneNode(true);
    copy.querySelector('button').removeAttribute('id');
    const text = copy.querySelector('textarea');
    text.value = note.value;
    front.append(copy);
    flap.append(front);
    form.append(flap);
    text.scrollTop = scrollTop;
  }
  form.classList.add('sending');
}

form.onsubmit = async event => {
  event.preventDefault();
  if (send.disabled) return;
  form.inert = true;
  if (deliver) {
    send.disabled = true;
    feedback.textContent = editing ? 'Saving…' : 'Sending…';
    try {
      const signature = [...sign.querySelectorAll('path')].map(path =>
        path.getAttribute('d').replace(/\d+\.\d+/g, n => String(Math.round(Number(n)*10)/10))
      );
      await deliver(note.value.trim(), signature);
      feedback.textContent = '';
    } catch (error) {
      form.inert = false;
      validate();
      feedback.textContent = error.message || (editing ? 'Couldn’t save your wish. Please try again.' : 'Couldn’t send your wish. Please try again.');
      return;
    }
  }
  send.hidden = true;
  if (!reduced.matches) {
    foldLetter();
    await Promise.all(form.getAnimations().map(a => a.finished));
  }
  form.hidden = true;
  const title = get('h1');
  title.textContent = editing ? 'The wish is updated. Thank you' : 'The wish is sent. Thank you';
  if (deliver) {
    back.classList.add('complete');
    back.textContent = back.getAttribute('aria-label');
    back.focus();
  }
  if (!reduced.matches) title.animate({opacity:[0,1]},500);
};

const snow = get('#snow');
const ctx = snow.getContext('2d');
const flakes = [];
let snowFrame, lastTime, elapsed = 0;

function drawSnow(time) {
  const dt = Math.min((time - lastTime) / 1000, 0.1);
  lastTime = time;
  elapsed += dt;
  ctx.clearRect(0, 0, snow.width, snow.height);
  for (const flake of flakes) {
    flake.y += flake.speed * dt;
    if (flake.y > snow.height + 3) {
      flake.y -= snow.height + 6;
      flake.x = Math.random() * snow.width;
    }
    const drift = 7 * Math.sin(elapsed * flake.frequency + flake.phase);
    ctx.fillStyle = flake.color;
    ctx.beginPath();
    ctx.arc(flake.x + drift, flake.y, flake.radius, 0, Math.PI * 2);
    ctx.fill();
  }
  if (!reduced.matches) snowFrame = requestAnimationFrame(drawSnow);
}

function refreshSnow() {
  cancelAnimationFrame(snowFrame);
  lastTime = performance.now();
  drawSnow(lastTime);
}

function scatterSnow() {
  snow.width = innerWidth;
  snow.height = innerHeight;
  flakes.length = 0;
  for (let i = 0; i < snow.width * snow.height / 5200; i++) {
    const depth = Math.random() ** 3;
    flakes.push({
      x: Math.random() * snow.width,
      y: Math.random() * snow.height,
      radius: .5 + depth * 2,
      speed: 5 + depth * 8 + Math.random() * 3,
      frequency: .25 + Math.random() * .35,
      phase: Math.random() * Math.PI * 2,
      color: 'rgba(255,250,228,' + (.15 + Math.random() * .55) + ')'
    });
  }
  refreshSnow();
}
scatterSnow();
window.addEventListener('resize', scatterSnow);
reduced.addEventListener('change', refreshSnow);
