// Regional layers use the same orthographic projection and camera as the globe.
const rad = Math.PI / 180;
const geometry = {};
let loading;

function decodePath(path, lon, lat) {
  const offsets = [];
  let number = 0, shift = 0;
  for (let i = 0; i < path.length; i++) {
    const value = path.charCodeAt(i) - 63;
    number |= (value & 31) << shift;
    if (value >= 32) { shift += 5; continue; }
    offsets.push((number >>> 1) ^ -(number & 1));
    number = shift = 0;
  }
  const vectors = new Float32Array(offsets.length / 2 * 3);
  for (let i=0, j=0; i<offsets.length; i+=2) {
    lon += offsets[i] / 1000;
    lat += offsets[i+1] / 1000;
    const cos = Math.cos(lat * rad);
    vectors[j++] = cos * Math.sin(lon * rad);
    vectors[j++] = Math.sin(lat * rad);
    vectors[j++] = cos * Math.cos(lon * rad);
  }
  return vectors;
}

export function loadMap() {
  if (!loading) loading = import('./atlas.js').then(({default: tiles}) => {
    geometry.tiles = tiles.map(([lon,lat,layers]) => {
      const a=(lon+5)*rad, b=(lat+5)*rad;
      return {lon,lat,layers,center:[Math.cos(b)*Math.sin(a),Math.sin(b),Math.cos(b)*Math.cos(a)]};
    });
  }).catch(error => { loading = null; throw error; });
  return loading;
}

export function drawDetail(ctx, camera, opacity) {
  if (!geometry.tiles || opacity <= 0) return;
  const {radius, cx, cy, sinA, cosA, sinB, cosB} = camera;
  const margin = radius * .14 + 3; // A 10-degree tile is at most 7.1 degrees from its center.
  const visible = geometry.tiles.filter(({center:[x,y,z]}) => {
    const depth = x*sinA + z*cosA;
    return depth*cosB + y*sinB > -.14 &&
      Math.abs((x*cosA - z*sinA)*radius) < cx + margin &&
      Math.abs((depth*sinB - y*cosB)*radius) < cy + margin;
  });
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = '#e4e4e4';
  ctx.fillRect(0,0,cx*2,cy*2);
  function layer(key,color,lineWidth) {
    ctx.beginPath();
    for (const tile of visible) {
      const paths = tile.layers[key];
      if (!paths) continue;
      for (let k=0;k<paths.length;k++) {
        if (typeof paths[k] === 'string') paths[k] = decodePath(paths[k],tile.lon,tile.lat);
        const v = paths[k];
        for (let i=0;i<v.length;i+=3) {
          const depth = v[i]*sinA + v[i+2]*cosA;
          const px = cx + (v[i]*cosA - v[i+2]*sinA)*radius;
          const py = cy + (depth*sinB - v[i+1]*cosB)*radius;
          if (i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
        }
        if (!lineWidth) ctx.closePath();
      }
    }
    if (lineWidth) { ctx.strokeStyle=color;ctx.lineWidth=lineWidth;ctx.stroke(); }
    else { ctx.fillStyle=color;ctx.fill('evenodd'); }
  }
  layer('land','#fafafa');
  layer('urban','#d3d3d3');
  layer('lake','#e4e4e4');
  ctx.lineJoin='round';ctx.lineCap='round';
  layer('river','#b5b5b5',1);
  layer('road','#adadad',1.25);
  layer('road','#fff',.55);
  ctx.setLineDash([3,3]);
  layer('border','#919191',1);
  ctx.restore();
}
