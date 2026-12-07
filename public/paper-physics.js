// Floor coordinates are CSS pixels and velocities are pixels per millisecond.
export function contain(paper, floor) {
  const {radius} = paper;
  const x = Math.max(radius, Math.min(floor.width - radius, paper.x));
  const y = Math.max(radius, Math.min(floor.height - radius, paper.y));
  if ((paper.x - x) * paper.vx > 0) paper.vx *= -.36;
  if ((paper.y - y) * paper.vy > 0) paper.vy *= -.36;
  paper.x = x;
  paper.y = y;
}

function roomAlong(paper, nx, ny, floor) {
  const horizontal = nx < 0 ? paper.radius - paper.x : floor.width - paper.radius - paper.x;
  const vertical = ny < 0 ? paper.radius - paper.y : floor.height - paper.radius - paper.y;
  return Math.max(0, Math.min(nx ? horizontal / nx : Infinity, ny ? vertical / ny : Infinity));
}

function collide(a, b, floor, bounce) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  const overlap = a.radius + b.radius - distance;
  if (overlap <= 0) return;
  const nx = distance ? dx / distance : 1;
  const ny = distance ? dy / distance : 0;
  // The hand resists a bump, but yields when a neighbour is pinned against a wall.
  const weightA = (a.held ? .18 : 1) / (a.radius * a.radius);
  const weightB = (b.held ? .18 : 1) / (b.radius * b.radius);
  const shareA = weightA / (weightA + weightB);
  const shareB = 1 - shareA;
  const roomA = roomAlong(a, -nx, -ny, floor);
  const roomB = roomAlong(b, nx, ny, floor);
  const moveA = Math.min(roomA, Math.max(overlap * shareA, overlap - roomB));
  const moveB = Math.min(roomB, overlap - moveA);
  a.x -= nx * moveA;
  a.y -= ny * moveA;
  b.x += nx * moveB;
  b.y += ny * moveB;
  const approach = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (!bounce || approach <= 0) return;
  const impulse = 1.32 * approach;
  a.vx -= nx * impulse * shareA;
  a.vy -= ny * impulse * shareA;
  b.vx += nx * impulse * shareB;
  b.vy += ny * impulse * shareB;
}

export function resolveContacts(papers, floor, bounce = true) {
  // Sort a copy so contact order never changes keyboard navigation.
  const order = papers.slice();
  for (let pass = 0; pass < 4; pass++) {
    order.forEach(paper => contain(paper, floor));
    order.sort((a, b) => (a.x - a.radius) - (b.x - b.radius));
    for (let i = 0; i < order.length; i++) {
      const a = order[i];
      for (let j = i + 1; j < order.length; j++) {
        const b = order[j];
        if (b.x - b.radius >= a.x + a.radius) break;
        if (Math.abs(a.y - b.y) < a.radius + b.radius) collide(a, b, floor, bounce);
      }
    }
  }
  papers.forEach(paper => contain(paper, floor));
}

export function advanceFloor(papers, floor, elapsed) {
  // Small steps keep opposing flicks from crossing between contact checks.
  const steps = Math.max(1, Math.ceil(elapsed / 6));
  const dt = elapsed / steps;
  const friction = Math.exp(-dt / 175);
  for (let step = 0; step < steps; step++) {
    for (const paper of papers) {
      if (paper.held) continue;
      paper.x += paper.vx * dt;
      paper.y += paper.vy * dt;
      paper.angle += (paper.vx + paper.vy * .45) * dt * .55;
      paper.vx *= friction;
      paper.vy *= friction;
    }
    resolveContacts(papers, floor);
  }
  for (const paper of papers) {
    if (paper.held || Math.hypot(paper.vx, paper.vy) < .012) paper.vx = paper.vy = 0;
  }
}

export function dragAcrossFloor(paper, papers, floor, x, y, dt, bounce) {
  const startX = paper.x, startY = paper.y;
  const dx = x - startX, dy = y - startY;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 8));
  const speedLimit = Math.min(1, 1.6 * dt / (Math.hypot(dx, dy) || 1));
  const vx = dx / dt * speedLimit, vy = dy / dt * speedLimit;
  for (let i = 0; i < steps; i++) {
    paper.x += dx / steps;
    paper.y += dy / steps;
    paper.vx = vx;
    paper.vy = vy;
    resolveContacts(papers, floor, bounce);
  }
  paper.angle += (paper.x - startX + (paper.y - startY) * .45) * .4;
  paper.vx = paper.vy = 0;
  return {vx, vy};
}
