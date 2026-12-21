import { people } from './team.js';

const get = id => document.getElementById(id);
const day = 86400000;

// December in New York is UTC-5. Count calendar days, not 24-hour intervals.
export function showGiving(access) {
  const {session, given, editable = [], required, must, release, now, wishes} = access;
  const days = Math.max(0, Math.ceil((release - now) / day));
  const complete = given.length >= required && (!must || given.includes(must));
  const solo = required === 0;
  get('release-title').textContent = wishes ? 'Your wrapped is ready, ' + people.find(person => person.id === session.member).name :
    solo && days ? 'Your wrapped will be available on Dec 22.' :
    days ? 'Your wrapped will be available on Dec 22 in ' + days + (days === 1 ? ' day.' : ' days.') :
    'Unlock your wrapped.';
  // Nothing to give (Shak): only the release line, no instructions or wish list.
  document.querySelector('#giving .recipients').hidden = solo;
  get('giving').classList.toggle('is-solo', solo);
  get('countdown').hidden = !solo || !!wishes;
  if (solo && !wishes) startCountdown(release, now); else stopCountdown();
  const instructions = get('instructions');
  instructions.hidden = solo;
  if (complete) {
    instructions.textContent = 'Thank you for sending your New Year’s wishes!';
  } else {
    const highlight = document.createElement('mark');
    highlight.textContent = must ? 'Shak and at least 3 other' : 'at least 3';
    instructions.replaceChildren("To unlock your wrapped, leave a New Year's note for ", highlight, ' teammates.');
  }
  document.querySelector('.giving-back').href = '#' + session.member;
  // The server only offers a preview on the local dev server or to early-access members.
  get('preview-wrapped').hidden = !access.preview;
  get('view-wrapped').hidden = !wishes;
  get('view-wrapped').href = '#' + session.member + '/globe';
  get('given-count').textContent = given.length + (given.length === 1 ? ' wish given' : ' wishes given');
  get('given-dots').replaceChildren(...Array.from({length:required}, (_, i) => {
    const dot = document.createElement('i');
    if (i < given.length) dot.classList.add('filled');
    return dot;
  }));

  const teammates = people.filter(person => person.id !== session.member);
  const sent = teammates.filter(person => given.includes(person.id));
  const remaining = teammates.filter(person => !given.includes(person.id));
  remaining.sort((a, b) => Number(b.id === must) - Number(a.id === must));
  const recipients = [...sent, ...remaining];
  const rows = recipients.map((person, index) => {
    const row = document.createElement('li');
    row.className = 'recipient-row';
    row.style.setProperty('--row', Math.min(index, 5));
    const photo = document.createElement('img');
    photo.className = 'recipient-photo';
    photo.src = person.portrait;
    photo.alt = '';
    const name = document.createElement('span');
    name.className = 'recipient-name';
    name.textContent = person.name;
    const done = index < sent.length;
    row.classList.toggle('sent', done);
    if (person.id === must && !done) {
      const label = document.createElement('small');
      label.textContent = 'Must wish*';
      name.append(label);
    }
    const action = document.createElement(done ? 'span' : 'a');
    let edit;
    if (done) {
      action.className = 'wish-check';
      action.textContent = '✓';
      action.setAttribute('role','img');
      action.setAttribute('aria-label','Wish sent to ' + person.name);
      if (editable.includes(person.id)) {
        edit = document.createElement('a');
        edit.className = 'edit-wish';
        edit.href = '#' + person.id + '/edit';
        edit.textContent = 'Edit wish';
        edit.setAttribute('aria-label','Edit wish for ' + person.name);
      }
    } else {
      action.className = 'write-wish';
      action.href = '#' + person.id + '/wish';
      action.textContent = 'Write a wish';
      action.setAttribute('aria-label','Write a wish for ' + person.name);
    }
    // The letter opens from, and closes back into, whichever control carries data-to.
    (edit || action).dataset.to = person.id;
    row.append(photo, name, ...(edit ? [edit] : []), action);
    return row;
  });
  get('recipient-list').replaceChildren(...rows);
}

// Shak's waiting screen: days, hours, minutes and seconds until release, in
// four tiles. A digit that changes drops down out of its tile as the next one
// falls in from the top. The server's clock sets the offset, so a wrong local clock is ignored.
const UNITS = [['Days', 86400], ['Hours', 3600], ['Minutes', 60], ['Seconds', 1]];
let timer = 0;
function stopCountdown() { clearTimeout(timer); timer = 0; }
function startCountdown(release, serverNow) {
  stopCountdown();
  const skew = serverNow - Date.now();
  const box = get('countdown');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tiles = UNITS.map(([label]) => {
    const tile = document.createElement('div');
    tile.className = 'count-tile' + (label === 'Seconds' ? ' count-seconds' : '');
    const num = document.createElement('span');
    num.className = 'count-num';
    num.setAttribute('aria-hidden', 'true');
    const name = document.createElement('span');
    name.className = 'count-label';
    name.textContent = label;
    tile.append(num, name);
    return {tile, num, digits: []};
  });
  box.replaceChildren(...tiles.map(t => t.tile));
  const status = document.createElement('span');
  status.className = 'sr-only';
  box.append(status);

  function setDigits(entry, text, animate) {
    while (entry.digits.length < text.length) {
      const slot = document.createElement('span');
      slot.className = 'count-digit';
      const glyph = document.createElement('span');
      glyph.className = 'count-glyph';
      slot.append(glyph);
      entry.num.append(slot);
      entry.digits.push({slot, value: ''});
    }
    while (entry.digits.length > text.length) entry.digits.pop().slot.remove();
    [...text].forEach((char, i) => {
      const digit = entry.digits[i];
      if (digit.value === char) return;
      const old = digit.slot.lastElementChild;
      if (!animate || !digit.value || reduced.matches) {
        old.textContent = char;
      } else {
        const glyph = document.createElement('span');
        glyph.className = 'count-glyph';
        glyph.textContent = char;
        digit.slot.append(glyph);
        // Both faces move together, then ease into a stationary, flat numeral.
        const timing = {duration: 420, easing: 'cubic-bezier(.28,.08,.18,1)'};
        const center = {transform: 'translateY(0) rotateX(0deg)', opacity: 1};
        const edge = direction => ({
          transform: `translateY(${direction * 88}%) rotateX(${direction * 65}deg)`,
          opacity: 0
        });
        old.animate([center, edge(1)], timing).finished.then(() => old.remove(), () => old.remove());
        glyph.animate([edge(-1), center], timing);
      }
      digit.value = char;
    });
  }
  let lastMinute = -1;
  function tick(animate) {
    if (!box.isConnected || document.body.dataset.screen !== 'giving') { stopCountdown(); return; }
    const remaining = release - (Date.now() + skew);
    const seconds = Math.max(0, Math.ceil(remaining / 1000));
    let left = seconds;
    const parts = UNITS.map(([, size]) => { const n = Math.floor(left / size); left -= n * size; return n; });
    parts.forEach((n, i) => setDigits(tiles[i], String(n).padStart(2, '0'), animate));
    const minute = Math.floor(seconds / 60);
    if (minute !== lastMinute) {
      lastMinute = minute;
      status.textContent = `${parts[0]} days, ${parts[1]} hours and ${parts[2]} minutes until your Wrapped opens.`;
    }
    // Re-align on every tick, including after a background tab resumes.
    if (seconds > 0) timer = setTimeout(() => tick(true), remaining - (seconds - 1) * 1000);
    else stopCountdown();
  }
  tick(false);
}
