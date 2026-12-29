'use strict';
const $ = s => document.querySelector(s);
const send = (cmd, arg) => window.webkit?.messageHandlers?.glasswave?.postMessage(JSON.stringify({ cmd, arg }));
const cv = $('canvas');

// ---- glass renderer ----
const back = document.createElement('canvas');
let gl, flat, glass, ub;
function program(fs) {
  const vs = '#version 300 es\nvoid main(){vec2 t=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(t*2.-1.,0,1);}';
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  return p;
}
function setup() {
  gl = cv.getContext('webgl2', { alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('no WebGL 2');
  flat = program('#version 300 es\nprecision highp float;uniform sampler2D t;uniform vec2 z;out vec4 o;void main(){o=vec4(texture(t,vec2(gl_FragCoord.x,z.y-gl_FragCoord.y)/z).rgb,1);}');
  glass = program(GLASS_GLSL);
  gl.useProgram(glass);
  gl.uniform1i(gl.getUniformLocation(glass, 'gDesktop'), 0);
  gl.uniform1i(gl.getUniformLocation(glass, 'gSdf'), 1);
  // the shader has two uniform blocks; Flow is unused here but still needs a buffer behind it
  [['Params', 0, 176], ['Flow', 1, 400]].forEach(([name, slot, size]) => {
    const index = gl.getUniformBlockIndex(glass, name), b = gl.createBuffer();
    gl.uniformBlockBinding(glass, index, slot);
    gl.bindBuffer(gl.UNIFORM_BUFFER, b); gl.bufferData(gl.UNIFORM_BUFFER, size, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, slot, b);
    if (slot === 0) ub = b;
  });
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}
// Original wallpaper, drawn in code so the system ships no third-party art.
function wallpaper() {
  const W = cv.width = back.width = Math.round(innerWidth * devicePixelRatio);
  const H = cv.height = back.height = Math.round(innerHeight * devicePixelRatio);
  const c = back.getContext('2d'), g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#111a3a'); g.addColorStop(.5, '#1f6f8b'); g.addColorStop(1, '#f7a072');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  const colours = ['#ffd166', '#ef476f', '#06d6a0', '#8ecae6', '#ffffff'];
  for (let i = 0; i < 14; i++) {
    c.save();
    c.translate(W * ((i * .618) % 1), H * ((i * .377 + .1) % 1));
    c.rotate(-.6); c.globalAlpha = .55; c.fillStyle = colours[i % 5];
    const w = H * (.12 + (i % 4) * .06), h = H * .035;
    c.beginPath(); c.roundRect(-w / 2, -h / 2, w, h, h / 2); c.fill();
    c.restore();
  }
  if (gl) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, back); gl.generateMipmap(gl.TEXTURE_2D); }
  else { cv.getContext('2d')?.drawImage(back, 0, 0); }
}
function draw() {
  if (!gl) return;
  const W = cv.width, H = cv.height, d = devicePixelRatio, m = 60;
  gl.viewport(0, 0, W, H); gl.disable(gl.BLEND); gl.disable(gl.SCISSOR_TEST);
  gl.useProgram(flat); gl.uniform2f(gl.getUniformLocation(flat, 'z'), W, H); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.useProgram(glass); gl.enable(gl.BLEND); gl.enable(gl.SCISSOR_TEST); gl.bindBuffer(gl.UNIFORM_BUFFER, ub);
  for (const el of document.querySelectorAll('.glass:not([hidden])')) {
    const r = el.getBoundingClientRect(), blur = +el.dataset.blur;
    const box = [Math.max(0, (r.x - m) * d), Math.max(0, (r.y - m) * d), Math.min(W, (r.right + m) * d), Math.min(H, (r.bottom + m) * d)].map(Math.round);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, new Float32Array([
      W, H, (r.x + r.width / 2) * d, (r.y + r.height / 2) * d,
      r.width * d, r.height * d, 0, 0,
      W, H, d, 0,
      2.15, 6, .02, blur > 15 ? .28 : .08,
      0, +el.dataset.r, .22, 10,
      .1, .12, .2, 1,
      ...box,
      0, 4, m, 1,
      0, 1, blur, 0,
      0, 0, 0, 1,
      0, 1, 1, 0]));
    gl.scissor(box[0], H - box[3], box[2] - box[0], box[3] - box[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
let pending = false;
const redraw = () => { if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; draw(); }); } };
function paint() { wallpaper(); redraw(); }
try { setup(); } catch (e) { console.warn(e); gl = null; document.body.classList.add('flat'); }
onresize = paint;
cv.addEventListener('webglcontextlost', () => { gl = null; document.body.classList.add('flat'); });
document.addEventListener('transitionend', redraw);

// ---- clock and calendar ----
let shownDay = '';
function tick() {
  const n = new Date(), time = n.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  $('#now').textContent = time;
  $('#clock b').textContent = time;
  $('#clock span').textContent = n.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  if (shownDay === n.toDateString()) return;
  shownDay = n.toDateString();
  const first = new Date(n.getFullYear(), n.getMonth(), 1).getDay(), days = new Date(n.getFullYear(), n.getMonth() + 1, 0).getDate();
  const cells = [...Array(first).fill(''), ...Array.from({ length: days }, (_, i) => i + 1)];
  let rows = '<tr>' + 'SMTWTFS'.split('').map(x => `<td>${x}</td>`).join('') + '</tr>';
  for (let i = 0; i < cells.length; i += 7)
    rows += '<tr>' + cells.slice(i, i + 7).map(x => `<td class="${x === n.getDate() ? 'today' : ''}">${x}</td>`).join('') + '</tr>';
  $('#cal').innerHTML = `<b>${n.toLocaleDateString([], { month: 'long', year: 'numeric' })}</b><table>${rows}</table>`;
}
tick(); setInterval(tick, 1000);

// ---- widgets can be dragged ----
for (const el of document.querySelectorAll('.widget')) {
  el.onpointerdown = e => {
    const dx = e.clientX - el.offsetLeft, dy = e.clientY - el.offsetTop;
    el.setPointerCapture(e.pointerId);
    el.onpointermove = m => {
      el.style.left = Math.max(0, Math.min(innerWidth - el.offsetWidth, m.clientX - dx)) + 'px';
      el.style.top = Math.max(46, Math.min(innerHeight - el.offsetHeight, m.clientY - dy)) + 'px';
      redraw();
    };
    el.onpointerup = () => { el.onpointermove = null; };
  };
}

// ---- menu, launcher, dock ----
let apps = [];
function close() { $('#menu').hidden = $('#launcher').hidden = true; redraw(); }
function show(id) { const was = !$(id).hidden; close(); if (!was) { send('showdesktop'); $(id).hidden = false; redraw(); } return !was; }
function fill() {
  const q = $('#q').value.toLowerCase();
  $('#list').replaceChildren(...apps.filter(a => a.name.toLowerCase().includes(q)).map(a => {
    const b = document.createElement('button');
    b.textContent = a.name;
    b.onclick = () => { send('app', a.id); close(); };
    return b;
  }));
}
function openLauncher() { close(); show('#launcher'); $('#q').value = ''; fill(); $('#q').focus(); }
$('#logo').onclick = () => show('#menu');
$('#apps').onclick = () => $('#launcher').hidden ? openLauncher() : close();
$('#q').oninput = fill;
$('#q').onkeydown = e => { if (e.key === 'Enter') $('#list button')?.click(); };
addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
cv.onclick = close;
for (const b of document.querySelectorAll('[data-action]')) b.onclick = () => { send('action', b.dataset.action); close(); };

let dockKey = '';
window.glasswave = {
  openLauncher,
  init(d) { apps = d.apps; $('#install').hidden = !d.live; fill(); redraw(); },
  state(s) {
    $('#title').textContent = s.title;
    $('#batt').textContent = s.battery ? s.battery + '%' : '';
    const key = JSON.stringify(s.windows);
    if (key === dockKey) return;
    dockKey = key;
    $('#dock .sep').hidden = !s.windows.length;
    $('#wins').replaceChildren(...s.windows.map(w => {
      const b = document.createElement('button'), i = document.createElement('i'), t = document.createElement('span');
      i.textContent = (w.app[0] || '?').toUpperCase();
      t.textContent = w.app.slice(0, 9);
      b.title = w.title; b.append(i, t);
      b.onclick = () => send('focus', w.id);
      return b;
    }));
    redraw();
  }
};
paint();
send('ready');
