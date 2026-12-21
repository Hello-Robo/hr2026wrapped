// The glitch used for type: each glyph jitters sideways through a few clipped
// slices before it settles (in) or drops out (out).

// Wrap every character of root's text in its own span, leaving spaces and
// elements such as <br> in place. With hideFromReaders, the glyphs are hidden
// from assistive technology and one plain copy of the text is read instead.
export function splitGlyphs(root, className, hideFromReaders = false) {
  // Line breaks separate words for a screen reader too.
  const reading = root.cloneNode(true);
  reading.querySelectorAll('br').forEach(br => br.replaceWith(' '));
  const text = reading.textContent;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  // Each word's glyphs sit in a no-wrap span, so a line only breaks between words.
  for (const node of nodes) {
    node.replaceWith(...node.textContent.split(/(\s+)/).filter(Boolean).map(part => {
      if (/^\s+$/.test(part)) return document.createTextNode(part);
      const word = document.createElement('span');
      word.className = 'glyph-word';
      for (const character of part) {
        const span = document.createElement('span');
        span.className = className;
        span.textContent = character;
        if (hideFromReaders) span.setAttribute('aria-hidden', 'true');
        word.append(span);
      }
      return word;
    }));
  }
  if (hideFromReaders) {
    const copy = document.createElement('span');
    copy.className = 'sr-only';
    copy.textContent = text.replace(/\s+/g, ' ').trim();
    root.append(copy);
  }
  return root.querySelectorAll('.' + className);
}

const shiftEm = () => (Math.random() < .5 ? -1 : 1) * (.055 + Math.random() * .075);
const glyphDuration = () => 145 + Math.random() * 125;
export const longestGlyph = 270;

// entering: the glyph stays invisible until its cue, then glitches in.
// Otherwise a visible glyph only jitters and settles back.
export function glitchIn(letter, delay, entering = true) {
  const shift = shiftEm();
  const frames = [
    {opacity: entering ? 0 : 1, transform: 'translateX('+shift+'em)', clipPath: 'inset(12% -20% 35%)'},
    {opacity: 1, transform: 'translateX('+(-shift * .7)+'em)', clipPath: 'inset(30% -20% 0%)', offset: .25},
    {opacity: 1, transform: 'translateX('+(shift * .3)+'em)', clipPath: 'inset(0% -20% 7%)', offset: .69},
    {opacity: 1, transform: 'none', clipPath: 'none'}
  ];
  return letter.animate(frames.map(frame => ({...frame, easing:'steps(1, end)'})), {
    duration: glyphDuration(), delay, fill: entering ? 'backwards' : 'none'
  });
}

// The entrance played backwards: the glyph jitters through the same slices, then drops out.
export function glitchOut(letter, delay) {
  const shift = shiftEm();
  const frames = [
    {opacity: 1, transform: 'none', clipPath: 'none'},
    {opacity: 1, transform: 'translateX('+(shift * .3)+'em)', clipPath: 'inset(0% -20% 7%)', offset: .31},
    {opacity: 1, transform: 'translateX('+(-shift * .7)+'em)', clipPath: 'inset(30% -20% 0%)', offset: .75},
    {opacity: 0, transform: 'translateX('+shift+'em)', clipPath: 'inset(12% -20% 35%)'}
  ];
  return letter.animate(frames.map(frame => ({...frame, easing:'steps(1, end)'})), {
    duration: glyphDuration(), delay, fill: 'forwards'
  });
}

// Text that glitches in each time its section scrolls into view, in layers:
// each layer has its own start and spread (ms), so a chip can lead, the
// headline follow and the stats come last. Text set since the last call (a new
// person's name, a re-rendered section) is split afresh: old glyphs are
// unwrapped and the screen-reader copy rebuilt first.
const watched = new WeakMap();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
// Once everything has settled, the section gets a 'headline-settled' event (it
// bubbles), so its own animations can wait for the type to finish.
const inView = new WeakSet();
// A section with data-once plays its entrance a single time per page load. Leaving
// before the type settles doesn't count, so nobody misses it by scrolling past.
export const playedOnce = new Set();
const seen = new IntersectionObserver(entries => {
  for (const entry of entries) {
    const section = entry.target;
    // In view once it fills a third of the screen (a section taller than the
    // screen, like 04, can never be a third visible by its own height).
    const seenEnough = entry.isIntersecting && entry.intersectionRect.height >= entry.rootBounds.height * .35;
    // The neighbour of a full-screen section still touches the screen's edge, which
    // counts as intersecting. For a one-time entrance that is already out of view.
    const gone = !entry.isIntersecting || (section.dataset.once && entry.intersectionRect.height < 1);
    if (!seenEnough) { if (gone) inView.delete(section); continue; }
    if (inView.has(section)) continue;
    inView.add(section);
    const letters = reduced.matches ? [] : watched.get(section) || [];
    const played = letters.map(({letter, start, spread}) =>
      glitchIn(letter, start + Math.random() * spread).finished.catch(() => {}));
    Promise.all(played).then(() => {
      if (!inView.has(section)) return;
      const once = section.dataset.once;
      if (once) {
        if (playedOnce.has(once)) return;
        playedOnce.add(once);
        seen.unobserve(section);
      }
      section.dispatchEvent(new Event('headline-settled', {bubbles: true}));
    });
  }
}, {threshold: Array.from({length: 21}, (_, i) => i / 20)});

function resplit(text) {
  text.querySelectorAll(':scope > .sr-only[data-glitch-copy]').forEach(copy => copy.remove());
  text.querySelectorAll('.glyph-word, .glyph').forEach(glyph => glyph.isConnected && glyph.replaceWith(glyph.textContent));
  text.normalize();
  const letters = splitGlyphs(text, 'glyph', true);
  text.lastElementChild.dataset.glitchCopy = '';
  return letters;
}

export function glitchOnView(sections, layers) {
  for (const section of sections) {
    const letters = [];
    for (const {selector, start, spread} of layers)
      for (const text of section.querySelectorAll(selector))
        for (const letter of resplit(text)) letters.push({letter, start, spread});
    watched.set(section, letters);
    seen.unobserve(section);
    if (!playedOnce.has(section.dataset.once)) seen.observe(section);
  }
}
