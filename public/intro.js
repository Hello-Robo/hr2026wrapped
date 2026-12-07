import { splitGlyphs, glitchIn, glitchOut, longestGlyph } from './glitch.js';

export function createIntro(section) {
  const start = section.querySelector('#intro-start');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const glyphs = new Map();
  const groups = {scatter: '.intro-welcome', stack: '.intro-welcome', vanish: '.intro-credit', ready: '.intro-label'};
  // Longest glitch-out: the latest random start plus the longest glyph duration.
  const vanishSpread = 250, vanishTime = vanishSpread + longestGlyph;
  const animations = [];
  let timers = [];
  let exitController;

  for (const word of section.querySelectorAll('.glitch')) splitGlyphs(word, 'intro-glyph');
  for (const selector of new Set(Object.values(groups))) {
    glyphs.set(selector, section.querySelector(selector).querySelectorAll('.intro-glyph'));
  }

  function stopGlitch() {
    for (const animation of animations) animation.cancel();
    animations.length = 0;
  }

  function reveal(letter, delay, entering = true) {
    animations.push(glitchIn(letter, delay, entering));
  }

  function vanish(letter, delay) {
    animations.push(glitchOut(letter, delay));
  }

  function morphCredit() {
    shot('morph');
    const destinations = new Map();
    for (const line of section.querySelectorAll('.intro-credit .intro-line')) {
      destinations.set(line.dataset.match, [...line.querySelectorAll('.intro-glyph')]);
    }
    for (const line of section.querySelectorAll('.intro-welcome .intro-line')) {
      const oldLetters = [...line.querySelectorAll('.intro-glyph')];
      const newLetters = destinations.get(line.dataset.match) || [];
      // Measure before moving any glyph in this line. Pair characters by their
      // reading order, retaining the real font spacing and mobile layout.
      const oldRects = oldLetters.map(letter => letter.getBoundingClientRect());
      const newRects = newLetters.map(letter => letter.getBoundingClientRect());
      const arrivals = newLetters.map(() => 520 + Math.random() * 230);
      oldLetters.forEach((letter, i) => {
        const from = oldRects[i], to = newRects[i];
        if (!to) {
          animations.push(letter.animate([{opacity:1}, {opacity:0}], {
            delay: Math.random() * 220, duration: 240, fill:'forwards'
          }));
          return;
        }
        const destination = 'translate('+(to.left-from.left)+'px,'+(to.top-from.top)+'px)';
        animations.push(letter.animate([
          {transform:'none', opacity:1, easing:'cubic-bezier(.55,0,.2,1)'},
          {transform:destination, opacity:1, offset:.86},
          {transform:destination, opacity:0}
        ], {duration:arrivals[i] + 60, fill:'forwards'}));
      });
      newLetters.forEach((letter, i) => reveal(letter, arrivals[i]));
    }
  }

  function clearTimers() {
    timers.forEach(clearTimeout);
    timers = [];
  }

  function shot(name) {
    section.dataset.shot = name;
    start.disabled = name !== 'ready';
    stopGlitch();
    const letters = glyphs.get(groups[name]);
    if (letters && !reduced.matches) {
      for (const letter of letters) {
        if (name === 'vanish') vanish(letter, Math.random() * vanishSpread);
        else reveal(letter, Math.random() * 430, name !== 'stack');
      }
    }
  }

  function ready() {
    clearTimers();
    shot('ready');
  }

  function play() {
    hide();
    section.hidden = false;
    section.inert = false;
    if (reduced.matches) { ready(); return; }
    shot('scatter');
    // Complete the handoff before starting the credit’s uninterrupted reading hold.
    timers = [
      setTimeout(() => shot('stack'), 2150),
      setTimeout(morphCredit, 4350),
      setTimeout(() => shot('credit'), 5390),
      setTimeout(() => shot('vanish'), 8390),
      setTimeout(ready, 8390 + vanishTime)
    ];
  }

  function hide() {
    clearTimers();
    stopGlitch();
    exitController?.abort();
    exitController = undefined;
    section.querySelector('.intro-first-photo')?.remove();
    section.querySelector('.intro-portraits')?.remove();
    delete start.dataset.travelling;
    document.querySelector('#team').inert = false;
    document.querySelector('#team').classList.remove('intro-arriving');
    section.hidden = true;
    section.inert = true;
    delete section.dataset.shot;
  }

  const outline = start.querySelector('.intro-outline');
  const label = start.querySelector('.intro-label');

  function captureStart() {
    // Capture an in-progress hover too, before navigation or disabling the button
    // can change its focus, outline or label.
    const fill = getComputedStyle(start, '::before');
    const ring = getComputedStyle(outline);
    const text = getComputedStyle(label);
    start.style.setProperty('--clicked-fill', fill.transform);
    start.style.setProperty('--clicked-outline', ring.transform);
    start.style.setProperty('--clicked-outline-opacity', ring.opacity);
    start.style.setProperty('--clicked-label', text.transform);
    start.style.setProperty('--clicked-label-opacity', text.opacity);
    start.dataset.travelling = '';
  }

  // arrived runs once the team screen is showing.
  function leave(portrait, arrived) {
    clearTimers();
    const finish = () => {
      hide();
      portrait.focus({preventScroll:true});
      arrived?.();
    };
    if (reduced.matches) { finish(); return; }
    if (!start.hasAttribute('data-travelling')) captureStart();
    shot('exit');
    section.inert = true;

    const team = document.querySelector('#team');
    const cards = [...team.querySelectorAll('.person-card')];
    const focused = cards.indexOf(portrait);
    const bounds = section.getBoundingClientRect();
    const origin = start.getBoundingClientRect();
    const target = portrait.getBoundingClientRect();
    const radius = Math.min(bounds.width * .22, bounds.height * .30);
    const size = Math.min(radius * .47, target.width * .48);
    const cx = bounds.left + bounds.width / 2;
    const cy = bounds.top + bounds.height / 2;
    const fillTransform = start.style.getPropertyValue('--clicked-fill');
    const fillScale = fillTransform === 'none' ? 1 : new DOMMatrixReadOnly(fillTransform).a;
    const firstDiameter = origin.width * fillScale;
    const landed = size / firstDiameter;
    const homeScale = target.width / firstDiameter;
    const homeX = target.left + target.width / 2 - cx;
    const homeY = target.top + target.height / 2 - cy;

    // The photo dissolves in as the disc settles, and the ring starts unfurling
    // before that dissolve ends, so the phases read as one gesture.
    const travel = 520, dissolve = 230, dissolveAt = 260, labelFade = 120;
    const step = 189, unfurl = 684;
    // Quadratic ease-out. Use the same curve to locate the moving
    // predecessor when the next portrait emerges underneath it.
    const unfurlEase = 'cubic-bezier(.333333,.666667,.666667,1)';
    const progressAtNextCue = 1 - (1 - step / unfurl) ** 2;
    const cascade = dissolveAt + dissolve - 90;
    const lastArrival = cascade + Math.max(0, cards.length - 2) * step + unfurl;
    const zoom = lastArrival + 1000;
    const zoomDuration = 900;
    const move = 'cubic-bezier(.77,0,.175,1)';
    const arrive = 'cubic-bezier(.23,1,.32,1)';
    // Responds to the click at once instead of easing in from rest.
    const launch = 'cubic-bezier(.2,.8,.2,1)';
    exitController = new AbortController();
    const {signal} = exitController;
    const cue = (element, frames, delay, duration, easing) => {
      const animation = element.animate(frames, {delay, duration, easing, fill:'forwards'});
      signal.addEventListener('abort', () => animation.cancel(), {once:true});
      return animation;
    };

    const overlay = document.createElement('div');
    overlay.className = 'intro-portraits';
    overlay.setAttribute('aria-hidden', 'true');
    section.append(overlay);
    team.inert = true;
    team.classList.add('intro-arriving');

    const placeButton = (x, y, scale) =>
      'translate('+x+'px,'+y+'px) scale('+scale+')';
    const atTop = placeButton(0, -radius, landed);
    const atHome = placeButton(homeX, homeY, homeScale);
    cue(start, [{transform:'none'}, {transform:atTop}], 0, travel, launch);
    // Fade the label out rather than shrinking it into a smudge under the photo.
    cue(label, [{opacity:getComputedStyle(label).opacity}, {opacity:0}], 0, labelFade, 'ease-out');
    const first = portrait.querySelector('.photo').cloneNode();
    first.classList.add('intro-first-photo');
    start.append(first);
    cue(first, [{opacity:0}, {opacity:1}], dissolveAt, dissolve, arrive);

    const ringStyle = getComputedStyle(outline);
    // Counter the button's shrink so the fine outline stays legible.
    const compactStroke = 1 / landed + 'px';
    cue(outline, [{strokeWidth:ringStyle.strokeWidth}, {strokeWidth:compactStroke}], 0, travel, launch);
    cue(outline, [{opacity:ringStyle.opacity}, {opacity:1}], dissolveAt, dissolve, arrive);
    const homeRing = getComputedStyle(team.querySelector('.focus-ring'));
    const ringDiameter = target.width + 2 * parseFloat(homeRing.outlineOffset) + parseFloat(homeRing.outlineWidth);
    const ringScale = ringDiameter / (origin.width * homeScale);
    const homeStroke = parseFloat(homeRing.outlineWidth) / (homeScale * ringScale) + 'px';
    cue(outline, [
      {transform:ringStyle.transform, strokeWidth:compactStroke, stroke:ringStyle.stroke},
      {transform:'scale('+ringScale+')', strokeWidth:homeStroke, stroke:homeRing.outlineColor}
    ], zoom, zoomDuration, move);

    const angle = 360 / cards.length;
    const orbit = (degrees, scale) =>
      'translate(-50%,-50%) rotate('+degrees+'deg) translateY(-'+radius+'px) rotate('+(-degrees)+'deg) scale('+scale+')';
    const placePhoto = (x, y, scale) =>
      'translate(calc(-50% + '+x+'px),calc(-50% + '+y+'px)) scale('+scale+')';
    const homeRadius = portrait.offsetTop - (target.top + target.height/2 - team.getBoundingClientRect().top);

    let launchAngle = 0;
    for (let order = 1; order < cards.length; order++) {
      const card = cards[(focused + order) % cards.length];
      const photo = card.querySelector('.photo').cloneNode();
      photo.classList.add('intro-transition-photo');
      photo.style.width = size+'px';
      photo.style.zIndex = cards.length - order;
      overlay.append(photo);
      const degrees = order * angle;
      const radians = degrees * Math.PI / 180;
      const x = Math.sin(radians), y = -Math.cos(radians);
      const begin = cascade + (order-1) * step;
      cue(photo, [
        {transform:orbit(launchAngle, .30), opacity:1},
        {transform:orbit(degrees, 1), opacity:1}
      ], begin, unfurl, unfurlEase);
      launchAngle += (degrees - launchAngle) * progressAtNextCue;

      const dest = card.getBoundingClientRect();
      const dx = card.hidden ? homeX + x * homeRadius : dest.left + dest.width/2 - cx;
      const dy = card.hidden ? homeY + (1+y) * homeRadius : dest.top + dest.height/2 - cy;
      const diameter = card.hidden ? target.width * .8 : dest.width;
      cue(photo, [
        {transform:placePhoto(x*radius, y*radius, 1)},
        {transform:placePhoto(dx, dy, diameter/size)}
      ], zoom, zoomDuration, move);
    }

    const landing = cue(start, [{transform:atTop}, {transform:atHome}], zoom, zoomDuration, move);
    landing.addEventListener('finish', finish, {once:true, signal});
    window.addEventListener('resize', finish, {once:true, signal});
  }

  start.onclick = () => { captureStart(); location.hash = 'team'; };
  reduced.addEventListener('change', () => {
    if (section.hidden || !reduced.matches) return;
    if (section.inert) hide();
    else ready();
  });
  return { play, hide, leave };
}
