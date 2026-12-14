import { people } from './team.js';

const get = id => document.getElementById(id);
const day = 86400000;

// December in New York is UTC-5. Count calendar days, not 24-hour intervals.
export function showGiving(access) {
  const {session, given, required, must, release, now, wishes} = access;
  const days = Math.max(0, Math.ceil((release - now) / day));
  const complete = given.length >= required && (!must || given.includes(must));
  get('release-title').textContent = wishes ? 'Your wrapped is ready.' :
    days ? 'Your wrapped will be available on Dec 22 in ' + days + (days === 1 ? ' day.' : ' days.') :
    'Unlock your wrapped.';
  const instructions = get('instructions');
  if (complete) {
    instructions.textContent = 'Thank you for sending your New Year’s wishes!';
  } else {
    const highlight = document.createElement('mark');
    highlight.textContent = must ? 'Shak and at least 3 other' : 'at least 3';
    instructions.replaceChildren("To unlock your wrapped, leave a New Year's note for ", highlight, ' teammates.');
  }
  document.querySelector('.giving-back').href = '#' + session.member;
  get('preview-wrapped').hidden = !access.preview || !['localhost','127.0.0.1'].includes(location.hostname);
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
    action.dataset.to = person.id;
    if (done) {
      action.className = 'wish-check';
      action.textContent = '✓';
      action.setAttribute('role','img');
      action.setAttribute('aria-label','Wish sent to ' + person.name);
    } else {
      action.className = 'write-wish';
      action.href = '#' + person.id + '/wish';
      action.textContent = 'Write a wish';
      action.setAttribute('aria-label','Write a wish for ' + person.name);
    }
    row.append(photo, name, action);
    return row;
  });
  get('recipient-list').replaceChildren(...rows);
}
