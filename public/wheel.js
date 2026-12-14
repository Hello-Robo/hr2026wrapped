export function createWheel(section, people, setPortrait) {
  const cards = section.querySelector('#cards');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const count = people.length;
  const stepAngle = 360 / count;
  const links = people.map(person => {
    const link = document.createElement('a');
    link.href = '#' + person.id;
    link.className = 'person-card';
    link.draggable = false;
    link.setAttribute('aria-label', 'Open ' + person.name + '’s Wrapped');
    const photo = document.createElement('span');
    photo.className = 'photo';
    photo.setAttribute('aria-hidden', 'true');
    setPortrait(photo, person);
    link.append(photo);
    cards.append(link);
    return link;
  });

  let position = 0, target = 0, frame = 0, lastFrame = 0;
  let snapTimer = 0, scrollStart = null, drag = null, suppressClick = false;
  const wrap = n => ((n % count) + count) % count;
  const activeIndex = () => wrap(Math.round(position));

  function paint() {
    const active = activeIndex();
    const moveFocus = cards.contains(document.activeElement);
    for (const [i, link] of links.entries()) {
      const angle = (wrap(i - position + count / 2) - count / 2) * stepAngle;
      const hidden = Math.abs(angle) > 111;
      link.hidden = hidden;
      link.tabIndex = i === active ? 0 : -1;
      link.style.setProperty('--angle', angle + 'deg');
      const emphasis = Math.max(0, 1 - Math.abs(angle / stepAngle));
      link.style.setProperty('--scale', .80 + .20 * emphasis);
    }
    if (moveFocus && document.activeElement !== links[active]) links[active].focus({preventScroll:true});
  }

  function animate(now) {
    frame = 0;
    const dt = Math.min(50, now - lastFrame);
    lastFrame = now;
    position += (target - position) * (1 - Math.exp(-dt / 68));
    if (Math.abs(target - position) < .0008) position = target;
    paint();
    if (position !== target) frame = requestAnimationFrame(animate);
  }

  function move(next, instant = false) {
    target = next;
    if (reduced.matches || instant) {
      cancelAnimationFrame(frame);
      frame = 0;
      position = reduced.matches ? Math.round(target) : target;
      paint();
    } else if (!frame) {
      lastFrame = performance.now();
      frame = requestAnimationFrame(animate);
    }
  }

  function endScroll() {
    clearTimeout(snapTimer);
    const start = scrollStart;
    scrollStart = null;
    if (start === null) return;
    let stop = Math.round(target);
    if (stop === Math.round(start) && Math.abs(target - start) > .05)
      stop = Math.round(start) + Math.sign(target - start);
    move(stop);
  }

  section.addEventListener('wheel', event => {
    if (event.ctrlKey || event.metaKey) return;
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (!delta) return;
    event.preventDefault();
    if (scrollStart === null) scrollStart = target;
    const units = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? section.clientHeight : 1;
    const change = Math.max(-1.5, Math.min(1.5, delta * units / 165));
    move(target + change);
    clearTimeout(snapTimer);
    snapTimer = setTimeout(endScroll, 120);
  }, {passive:false});

  section.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    clearTimeout(snapTimer); scrollStart = null;
    suppressClick = false;
    drag = {id:event.pointerId, x:event.clientX, y:event.clientY, start:position};
  };
  section.onpointermove = event => {
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
    if (!suppressClick && Math.hypot(dx,dy) < 6) return;
    if (!suppressClick) section.setPointerCapture(event.pointerId);
    suppressClick = true;
    const distance = Math.abs(dx) > Math.abs(dy) ? dx : dy;
    move(drag.start - distance / Math.min(220, section.clientWidth * .31), true);
  };
  function release(event) {
    if (!drag || drag.id !== event.pointerId) return;
    const start = drag.start;
    drag = null;
    if (!suppressClick) return;
    let stop = Math.round(target);
    if (stop === Math.round(start) && Math.abs(target - start) > .12)
      stop = Math.round(start) + Math.sign(target - start);
    move(stop);
  }
  window.addEventListener('pointerup',release);
  window.addEventListener('pointercancel',release);
  section.addEventListener('click',event => {
    if (suppressClick && event.detail) { event.preventDefault(); suppressClick = false; }
  },true);

  document.addEventListener('keydown', event => {
    if (section.hidden || section.inert || event.altKey || event.ctrlKey || event.metaKey) return;
    const direction = {ArrowDown:1, ArrowRight:1, ArrowUp:-1, ArrowLeft:-1}[event.key];
    if (!direction && event.key !== 'Home' && event.key !== 'End') return;
    event.preventDefault(); clearTimeout(snapTimer); scrollStart = null;
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : Math.round(target) + direction;
    move(next,true);
    links[activeIndex()].focus({preventScroll:true});
  });
  paint();

  return {
    park(id) {
      clearTimeout(snapTimer); scrollStart = null; drag = null;
      move(id ? people.findIndex(person => person.id === id) : position,true);
    },
    resume() { paint(); }
  };
}
