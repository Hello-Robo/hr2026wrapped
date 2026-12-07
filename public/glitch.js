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
  for (const node of nodes) {
    node.replaceWith(...Array.from(node.textContent, character => {
      if (/\s/.test(character)) return document.createTextNode(character);
      const span = document.createElement('span');
      span.className = className;
      span.textContent = character;
      if (hideFromReaders) span.setAttribute('aria-hidden', 'true');
      return span;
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
