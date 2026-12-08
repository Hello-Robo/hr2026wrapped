// On a person's page, one wheel or trackpad gesture moves exactly one section.
// CSS snapping alone lets a hard flick (or trackpad momentum) fly past several
// sections; here the wheel is taken over and each gesture glides to the next or
// previous section, then waits for the gesture's momentum to die out before
// listening again. A section taller than the screen still scrolls through
// normally until its edge is reached. Touch keeps the native CSS snapping.

const QUIET = 180;   // ms without wheel events that ends a gesture
const NUDGE = 24;    // px of wheel travel before a gesture counts

export function createPager(isActive) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let moving = false, travel = 0, quietTimer = 0, settleTimer = 0;

  // Sections, plus the stops inside a pinned section (04's cards), in page order.
  const sections = () => [...document.querySelectorAll('#workspace :is(.story-panel, .story-section, .story-step)')]
    .filter(node => node.offsetParent !== null);
  // A pinned section is walked stop by stop, never scrolled through freely.
  const stepped = node => node.matches('.story-step') || !!node.querySelector(':scope > .story-step');

  // The section whose top is nearest the top of the screen.
  function currentIndex(list) {
    let best = 0, distance = Infinity;
    list.forEach((node, index) => {
      const gap = Math.abs(node.getBoundingClientRect().top);
      if (gap < distance) { distance = gap; best = index; }
    });
    return best;
  }

  function settle() {
    clearTimeout(settleTimer);
    window.removeEventListener('scrollend', settle);
    moving = false;
  }

  function go(node) {
    moving = true;
    window.scrollTo({top: window.scrollY + node.getBoundingClientRect().top, behavior: reduced.matches ? 'auto' : 'smooth'});
    window.addEventListener('scrollend', settle, {once: true});
    settleTimer = setTimeout(settle, 1000);
  }

  window.addEventListener('wheel', event => {
    if (!isActive() || event.defaultPrevented || event.ctrlKey || event.metaKey) return;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const direction = Math.sign(event.deltaY);
    if (!direction) return;
    const list = sections();
    if (!list.length) return;
    const index = currentIndex(list);
    const rect = list[index].getBoundingClientRect();

    // Let a tall section scroll natively until its far edge is on screen.
    const inside = direction > 0 ? rect.bottom > innerHeight + 2 : rect.top < -2;
    if (!moving && rect.height > innerHeight + 2 && inside && !stepped(list[index])) return;

    event.preventDefault();
    // A gesture lasts until the wheel goes quiet, so momentum can't trigger a second move.
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => { travel = 0; }, QUIET);
    if (moving || travel === Infinity) return;

    travel += Math.abs(event.deltaY) * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
    if (travel < NUDGE) return;
    travel = Infinity; // this gesture is spent
    // Part-way into a section, first line it back up; otherwise step to the neighbour.
    const offset = rect.top * direction > 2 ? 0 : direction;
    const next = list[index + offset];
    if (next) go(next);
  }, {passive: false});
}
