// Walk through the house in a browser. The light in every room was computed in Blender and is stored in data/, so the page only has to draw it.
import * as THREE from './three.module.min.js';
const $ = id => document.getElementById(id), still = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const W3 = (x, y, z) => new THREE.Vector3(x, z, y); // plan feet -> three (y up)
const need = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r; };
const S = await (await need('data/house.json?v=2')).json();
let bin = await (await need('data/house.bin.gz?v=2')).arrayBuffer(); { const b = new Uint8Array(bin, 0, 2); if (b[0] === 0x1f && b[1] === 0x8b) bin = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }

const view = $('view'), R = new THREE.WebGLRenderer({ canvas: view, antialias: true, powerPreference: 'high-performance' });
R.setPixelRatio(Math.min(devicePixelRatio || 1, coarse ? 1.5 : 1.75)); R.toneMapping = THREE.AgXToneMapping;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(68, 1, .12, 900);

/* pictures */
const loader = new THREE.TextureLoader(), waits = [], texs = {};
function pic(n, o = {}) { if (texs[n]) return texs[n]; const t = texs[n] = new THREE.Texture(); waits.push(loader.loadAsync(`data/${n}.webp?v=2`).then(l => { t.image = l.image; t.needsUpdate = true; }));
  t.colorSpace = o.raw ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = o.edge ? THREE.ClampToEdgeWrapping : o.mir ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping; t.anisotropy = 8; if (o.raw) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } return t; }
const LM = [0, 1, 2].map(i => pic('light' + i, { raw: 1, edge: 1 }));

/* materials: colour x stored light, plus reflections of the room you are in */
const dark = new THREE.WebGLCubeRenderTarget(4).texture, U = { cube: { value: dark }, on: { value: 0 }, at: { value: new THREE.Vector3() }, lo: { value: new THREE.Vector3() }, hi: { value: new THREE.Vector3() }, lods: { value: 8 } };
const DEC = 'vec3 dec(vec3 e){e*=e;return e/max(1.-e,.004);}\n', END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#ifdef TONE_MAPPING\ngl_FragColor.rgb=mix(gl_FragColor.rgb,gl_FragColor.rgb*gl_FragColor.rgb*(3.-2.*gl_FragColor.rgb),.45);\n#endif\n';
const VS = `varying vec2 vU;varying vec3 vW,vN;
#ifdef LMAP
attribute vec2 aT;varying vec2 vT;
#endif
#ifdef VLIT
attribute vec3 aV;varying vec3 vV;
#endif
void main(){vU=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=mat3(modelMatrix)*normal;
#ifdef LMAP
vT=aT;
#endif
#ifdef VLIT
vV=aV;
#endif
gl_Position=projectionMatrix*viewMatrix*w;}`;
const FS = DEC + `varying vec2 vU;varying vec3 vW,vN;uniform vec3 col;uniform float rough,k,size,lods,on;uniform sampler2D map,lmap;uniform samplerCube cube;uniform vec3 at,lo,hi;
#ifdef LMAP
varying vec2 vT;
#endif
#ifdef VLIT
varying vec3 vV;
#endif
vec3 refl(vec3 r,float ro){vec3 a=(hi-vW)/r,b=(lo-vW)/r,f=max(a,b);float d=min(min(f.x,f.y),f.z);vec3 q=all(greaterThan(vW,lo-.6))&&all(lessThan(vW,hi+.6))?vW+r*max(d,0.)-at:r;return textureLod(cube,q,ro*lods).rgb;}
void main(){vec3 N=normalize(vN),V=normalize(cameraPosition-vW);if(!gl_FrontFacing)N=-N;vec3 A=col,L=vec3(.35);float al=1.;
#ifdef MAP
vec2 u=vU/size;
#ifdef TURN
u=vec2(-u.y,u.x);
#endif
vec4 t=texture2D(map,u);A*=t.rgb*k;
#ifdef CUT
al=clamp((t.a-.4)/max(fwidth(t.a),.0001)+.5,0.,1.);if(al<.05)discard;
#endif
#endif
#ifdef LMAP
L=dec(texture2D(lmap,vT).rgb);
#endif
#ifdef VLIT
L=dec(vV);
#endif
float nv=abs(dot(N,V)),f5=pow(1.-nv,5.);vec3 c=A*L;
#if defined(METAL)
c=mix(A*.3,A*refl(reflect(-V,N),rough),on);
#elif defined(GLASSY)
float f=.045+.9*f5;gl_FragColor=vec4(mix(vec3(.3),refl(reflect(-V,N),.02),on),f*on);
#elif defined(SHINY)
c=mix(c,refl(reflect(-V,N),rough),(.036+(rough<.3?.6:.3)*f5)*on);
#endif
#ifndef GLASSY
gl_FragColor=vec4(c,al);
#endif
` + END + '}';
const cache = {};
function mat(m, lit, a) { const key = m + lit + a; if (cache[key]) return cache[key]; const j = S.mats[m];
  if (j.y === 'LAMP') return cache[key] = new THREE.ShaderMaterial({ vertexShader: 'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `void main(){gl_FragColor=vec4(${m === 'lamp' ? '5.,4.,2.8' : '5.,2.25,.5'},1.);` + END + '}' });
  const d = {}, shiny = j.r <= .6; if (lit === 'l') d.LMAP = 1; if (lit === 'v') d.VLIT = 1; if (j.t) d.MAP = 1; if (j.q) d.TURN = 1; if (j.al) d.CUT = 1; if (j.m > .5) d.METAL = 1; else if (j.y === 'GLASS') d.GLASSY = 1; else if (shiny) d.SHINY = 1;
  const o = new THREE.ShaderMaterial({ defines: d, vertexShader: VS, fragmentShader: FS, side: THREE.DoubleSide, uniforms: { ...U, col: { value: new THREE.Vector3(...j.c) }, rough: { value: Math.min(1, j.r) }, k: { value: j.k || 1 }, size: { value: j.s || 1 }, map: { value: j.t ? pic(j.t, { mir: j.mir }) : null }, lmap: { value: a >= 0 ? LM[a] : null } } });
  if (d.GLASSY) { o.transparent = true; o.depthWrite = false; } if (d.CUT) o.alphaToCoverage = true; return cache[key] = o; }

const groups = [0, 1, 2, 3, 4].map(() => { const g = new THREE.Group(); scene.add(g); return g; }), movers = { door: [], fan: [] };
for (const e of S.meshes) { const n = e.c, q = new Uint16Array(bin, e.p, n * 4), P = new Float32Array(n * 3), uq = new Uint16Array(bin, e.u, n * 2), T = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = e.lo[k] + q[i * 4 + k] / 65535 * e.r[k]; for (let k = 0; k < 2; k++) T[i * 2 + k] = e.ul[k] + uq[i * 2 + k] / 65535 * e.ur[k]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(bin, e.nn, n * 4), 4), 3, 0, true));
  if (e.t !== undefined) g.setAttribute('aT', new THREE.BufferAttribute(new Uint16Array(bin, e.t, n * 2), 2, true)); if (e.v !== undefined) g.setAttribute('aV', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint8Array(bin, e.v, n * 4), 4), 3, 0, true));
  g.setIndex(new THREE.BufferAttribute(e.x32 ? new Uint32Array(bin, e.x, e.i) : new Uint16Array(bin, e.x, e.i), 1));
  const m = new THREE.Mesh(g, mat(e.m, e.t !== undefined ? 'l' : e.v !== undefined ? 'v' : '', e.a)); m.position.set(...e.o); if (S.mats[e.m].y === 'GLASS') m.renderOrder = 2; groups[e.l].add(m);
  if (e.k) { const i = +e.k.replace(/\D/g, ''); (e.k[0] === 'd' ? (movers.door[i] ||= []) : (movers.fan[i] ||= [])).push(m); } }

/* sky, lawn and trees */
const skyDir = `vec3 skyAt(vec3 d){vec3 b=vec3(d.x,-d.z,d.y);float a=${(-91.7 * Math.PI / 180).toFixed(5)};vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*b.xy;float u=.5-atan(q.y,q.x)/6.283185,e=asin(clamp(b.z,-.08,1.))/3.14159265;return dec(textureLod(sky,vec2(u,1.-(.5-e)/.52734),0.).rgb);}`;
const skyT = pic('sky', { raw: 1 }), sky = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { sky: { value: skyT } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: DEC + 'uniform sampler2D sky;varying vec3 d;' + skyDir + 'void main(){gl_FragColor=vec4(skyAt(normalize(d)),1.);' + END + '}' })); sky.renderOrder = -5; scene.add(sky);
const lawn = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { sky: { value: skyT }, g: { value: pic('grass') }, l: { value: pic('ground', { raw: 1, edge: 1 }) } }, vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
  fragmentShader: DEC + 'uniform sampler2D sky,g,l;varying vec3 w;' + skyDir + 'void main(){vec2 p=w.xz*.3048;float n=texture2D(g,p*.031).g*2.;vec3 c=mix(texture2D(g,p*.42).rgb,texture2D(g,mat2(.45,.89,-.89,.45)*p*.23).rgb,smoothstep(.2,.7,n))*2.5;vec2 u=vec2((w.x-15.)/320.+.5,.5-(w.z-20.)/320.);vec2 e=smoothstep(.5,.42,abs(u-.5));vec3 L=mix(vec3(3.1,2.95,2.7),dec(texture2D(l,u).rgb),e.x*e.y);c*=L;vec3 v=w-cameraPosition;c=mix(c,skyAt(normalize(vec3(v.x,2.,v.z))),smoothstep(140.,560.,length(v)));gl_FragColor=vec4(c,1.);' + END + '}' })); lawn.position.y = -1.75; scene.add(lawn);
{ const far = [[-78, -20, 30], [-70, 18, 26], [-84, 60, 28], [-60, -52, 30], [-30, -70, 28], [2, -78, 34], [26, -66, 27], [52, -74, 33], [84, -50, 30], [100, -16, 28], [92, 20, 33], [104, 56, 28], [74, 38, 24], [-48, 40, 20], [-45, 8, 24], [70, -20, 26]];
  const T = [...S.trees.map(([x, y, h]) => [x, y, y > 60 ? h : Math.min(h, 11)]), ...far], g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('tr', new THREE.InstancedBufferAttribute(new Float32Array(T.flat()), 3)); g.instanceCount = T.length;
  // each tree is one picture out of sixteen, chosen by where you stand
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, alphaToCoverage: true, uniforms: { t: { value: pic('trees', { edge: 1 }) } }, vertexShader: 'attribute vec3 tr;varying vec2 u;void main(){float s=tr.z/3.41;vec3 c=vec3(tr.x,-1.6+1.75*s,tr.y),d=cameraPosition-c;float el=degrees(atan(d.y,length(d.xz))),i=mod(floor(atan(-d.z,d.x)/.785398+.5),8.),r=el>28.?1.:0.;vec3 f=normalize(d),x=normalize(cross(vec3(0.,1.,0.),f)),y=cross(f,x);if(r<.5){y=normalize(vec3(0.,1.,0.)+f*0.);}u=vec2((i+position.x*.498+.5)/8.,(position.y*.498+.5+1.-r)/2.);gl_Position=projectionMatrix*viewMatrix*vec4(c+(x*position.x+y*position.y)*3.2*s,1.);}', fragmentShader: 'uniform sampler2D t;varying vec2 u;void main(){vec4 c=texture2D(t,u);float a=clamp((c.a-.35)/max(fwidth(c.a),.0001)+.5,0.,1.);if(a<.05)discard;gl_FragColor=vec4(c.rgb*2.,a);' + END + '}' })); m.frustumCulled = false; groups[4].add(m); }

/* reflections: a small panorama of the room you are in, taken when you walk into it */
const cubeRT = new THREE.WebGLCubeRenderTarget(coarse ? 256 : 512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cubeCam = new THREE.CubeCamera(.15, 700, cubeRT); scene.add(cubeCam); U.lods.value = Math.log2(coarse ? 256 : 512) - 1;
function look(r) { // r: room, or null outside
  const z = r ? (r.name === 'Car porch' ? -1.5 : r.lvl * 10) : -1.5, c = r ? [(r.r[0] + r.r[2]) / 2, (r.r[1] + r.r[3]) / 2] : [10, 50], b = r && r.lvl < 2 && !['Car porch', 'Covered balcony'].includes(r.name) ? r.r : [-300, -300, 300, 300];
  if (r && ['Living room', 'Dining', 'Open kitchen', 'Family lounge'].some(n => r.name.startsWith(n))) U.lo.value.set(7.8, z, 15.5), U.hi.value.set(29.4, z + 9.58, 29.4); else U.lo.value.set(b[0], z, b[1]), U.hi.value.set(b[2], b[0] < 0 ? 300 : z + 9.58, b[3]);
  U.at.value.set(c[0], z + 4.8, c[1]); cubeCam.position.copy(U.at.value); U.on.value = 0; U.cube.value = dark; sky.position.copy(cubeCam.position); cubeCam.update(R, scene); U.cube.value = cubeRT.texture; U.on.value = 1; }
const EV = r => !r ? -.95 : r.name === 'Car porch' ? -.9 : r.lvl === 2 && r.name !== 'Staircase' ? -1 : r.name === 'Covered balcony' ? -.3 : /bed/i.test(r.name) ? .4 : /toilet|bath/i.test(r.name) ? .55 : r.name === 'Staircase' ? .35 : r.lvl ? .05 : -.25; let ev = -.95;

/* walking */
const RAD = .55, EYE = 5.25, me = { x: 10, y: 62, z: -1.5, h: 2, p: 9 }, D2R = Math.PI / 180; // h: heading in degrees, 0 = north, 90 = east; p: pitch
const solids = S.solids, CELL = 2, cells = new Map();
for (const b of solids) if ((b[3] - b[0]) * (b[4] - b[1]) < 3000) for (let i = Math.floor((b[0] - 1) / CELL); i <= (b[3] + 1) / CELL; i++) for (let j = Math.floor((b[1] - 1) / CELL); j <= (b[4] + 1) / CELL; j++) { const k = i * 1000 + j; cells.has(k) ? cells.get(k).push(b) : cells.set(k, [b]); }
function ground(x, y, z) { let g = -1.5; for (const f of S.floors) if (x >= f[0] && x <= f[2] && y >= f[1] && y <= f[3] && f[4] <= z + .9 && f[4] > g) g = f[4]; return g; }
function push(x, y, z) { // slide a circle out of everything between knee and head height
  for (let k = 0; k < 3; k++) { let hit = false; for (const b of cells.get(Math.floor(x / CELL) * 1000 + Math.floor(y / CELL)) || []) { if (b[5] <= z + 1.05 || b[2] >= z + 5.7) continue; const cx = Math.min(Math.max(x, b[0]), b[3]), cy = Math.min(Math.max(y, b[1]), b[4]), dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy); if (d >= RAD) continue; hit = true;
      if (d > 1e-5) { x = cx + dx / d * RAD; y = cy + dy / d * RAD; } else { const e = [x - b[0], b[3] - x, y - b[1], b[4] - y], m = e.indexOf(Math.min(...e)); if (m === 0) x = b[0] - RAD; else if (m === 1) x = b[3] + RAD; else if (m === 2) y = b[1] - RAD; else y = b[4] + RAD; } } if (!hit) break; }
  return [x, y]; }
function step(dx, dy) { const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .2)); for (let i = 0; i < n; i++) { const [x, y] = push(me.x + dx / n, me.y + dy / n, me.z); me.x = Math.min(70, Math.max(-40, x)); me.y = Math.min(72, Math.max(-40, y)); me.z = ground(me.x, me.y, me.z); } }
let eyeZ = me.z + EYE, mode = 'walk', floorShown = 2, last = 0; const keys = new Set(), stick = { x: 0, y: 0 }, orb = { yaw: 24, pitch: 52, d: 78 };
const level = () => me.z >= 19 ? 2 : me.z >= 9 ? 1 : 0;
function roomAt() { const l = level(); if (me.z < -1.4 && !(me.x > 0 && me.x < 30 && me.y > 29 && me.y < 40)) return null; let best = null; for (const r of S.rooms) if (r.lvl === l && me.x >= r.r[0] && me.x <= r.r[2] && me.y >= r.r[1] && me.y <= r.r[3]) { const a = (r.r[2] - r.r[0]) * (r.r[3] - r.r[1]); if (!best || a < best.a) best = { r, a }; } if (l === 2 && me.y > 15.5 && me.y < YF && me.x < 7.8) return S.rooms.findLast(r => r.name === 'Staircase'); return best && best.r; }
const YF = 29.625, LV = ['Ground floor', 'First floor', 'Terrace'];

/* interface */
const list = $('rooms'), labels = $('labels'), btn = new Map();
function go(r) { setMode('walk'); me.x = r.x; me.y = r.y; me.z = r.lvl * 10; if (r.name === 'Car porch') me.z = -1.5; me.h = r.h; me.p = r.name.startsWith('Toilet') ? -16 : -7; eyeZ = me.z + EYE; list.classList.remove('open'); $('broom').setAttribute('aria-expanded', false); hideHelp(); if (!coarse) view.focus({ preventScroll: true }); }
[0, 1, 2].forEach(l => { const h = document.createElement('h2'); h.textContent = LV[l]; list.append(h); if (l === 0) { const b = document.createElement('button'); b.textContent = 'Front of house'; b.onclick = () => { go({ name: 'front', x: 10, y: 62, lvl: 0, h: 2 }); me.z = -1.5; me.p = 9; eyeZ = me.z + EYE; }; list.append(b); btn.set(null, b); }
  for (const r of S.rooms.filter(r => r.lvl === l)) { const b = document.createElement('button'); b.textContent = l === 2 ? 'Open terrace' : r.name; b.onclick = () => go(r); list.append(b); btn.set(r, b); const t = document.createElement('button'); t.textContent = r.name; t.onclick = () => go(r); t.hidden = true; t.tabIndex = -1; labels.append(t); r.label = t; } });
$('broom').onclick = () => $('broom').setAttribute('aria-expanded', list.classList.toggle('open'));
const helpText = { walk: coarse ? 'Push the round pad to walk and drag anywhere to look around. Doors open as you reach them, and the stairs go up to the terrace.' : 'Walk with <b>W A S D</b> or the arrow keys, and drag to look around. Hold <b>Shift</b> to go faster. Doors open as you reach them, and the stairs go up to the terrace.', over: coarse ? 'Drag to turn the house and pinch to zoom. Tap a room name to stand inside it.' : 'Drag to turn the house and scroll to zoom. Click a room name to stand inside it.' }, seen = {};
function help(k) { if (seen[k]) return hideHelp(); $('htext').innerHTML = helpText[k]; $('help').hidden = false; } function hideHelp() { seen[mode] = 1; $('help').hidden = true; } $('hok').onclick = hideHelp;
function showFloors() { const o = mode === 'over'; groups[0].visible = true; groups[1].visible = !o || floorShown >= 1; groups[2].visible = !o || floorShown >= 2; groups[4].visible = !o; for (const r of S.rooms) r.label.hidden = !o || r.lvl !== floorShown; }
function setMode(m) { if (m !== mode) { if (m === 'over') floorShown = level(); mode = m; } $('mwalk').setAttribute('aria-pressed', m === 'walk'); $('mover').setAttribute('aria-pressed', m === 'over'); $('stick').classList.toggle('on', m === 'walk'); showFloors(); help(m); }
$('mwalk').onclick = () => setMode('walk'); $('mover').onclick = () => setMode('over');
for (const b of $('floors').children) b.onclick = () => { const l = +b.dataset.l; if (mode === 'over') { floorShown = l; showFloors(); } else if (l !== level()) go(S.rooms.find(r => r.lvl === l && r.name === ['Living room', 'Family lounge', 'Terrace'][l])); };

/* plan */
const map = $('map'), mg = map.getContext('2d'), MS = 12, bgs = [0, 1, 2].map(l => { const c = document.createElement('canvas'); c.width = 380; c.height = 506; const g = c.getContext('2d'); g.fillStyle = '#fbf7ef'; g.fillRect(0, 0, 380, 506); g.setTransform(MS, 0, 0, MS, 10, 13);
  if (l < 2 || 1) { g.fillStyle = '#f1e8d9'; g.fillRect(0, 0, 30, 40); } const lo = l * 10 + (l ? 0 : 0);
  for (const [v, w, x, y, a, b] of S.plan) if (v === l) { g.fillStyle = w ? '#2a211b' : '#d3c3ab'; g.fillRect(x, y, a, b); }
  g.strokeStyle = '#8d7a66'; g.lineWidth = .12; for (let k = 0; k <= 8; k++) { if (l === 2) break; g.beginPath(); g.moveTo(.75, 19.1 + k * 10 / 12); g.lineTo(7.6, 19.1 + k * 10 / 12); g.stroke(); } return c; });
let mapKey = ''; function drawMap() { const l = mode === 'over' ? floorShown : level(), k = [l, me.x.toFixed(1), me.y.toFixed(1), me.h | 0, mode].join(); if (k === mapKey) return; mapKey = k; mg.setTransform(1, 0, 0, 1, 0, 0); mg.drawImage(bgs[l], 0, 0); for (const b of $('floors').children) b.setAttribute('aria-pressed', +b.dataset.l === l); if (mode === 'over') return;
  const x = Math.min(29.5, Math.max(.5, me.x)), y = Math.min(39.6, Math.max(.4, me.y)); mg.translate(10 + x * MS, 13 + y * MS); mg.rotate(me.h * D2R); mg.fillStyle = '#9c4a3055'; mg.beginPath(); mg.moveTo(0, 0); mg.arc(0, 0, 74, -2.1, -1.04); mg.fill(); mg.fillStyle = '#9c4a30'; mg.beginPath(); mg.arc(0, 0, 11, 0, 7); mg.fill(); mg.strokeStyle = '#fff'; mg.lineWidth = 3; mg.stroke(); }
map.onclick = e => { const b = map.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width * 380 - 10) / MS, y = ((e.clientY - b.top) / b.height * 506 - 13) / MS, l = mode === 'over' ? floorShown : level(); if (x < 0 || y < 0 || x > 30 || y > 40) return; setMode('walk'); const z = ground(x, y, l * 10); if (l && z < l * 10 - 5.5) return; const [a, c] = push(x, y, z); me.x = a; me.y = c; me.z = z; eyeZ = z + EYE; hideHelp(); };

/* input */
const KEY = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr', KeyQ: 'tl', KeyE: 'tr', ShiftLeft: 'run', ShiftRight: 'run' };
addEventListener('keydown', e => { const k = KEY[e.code]; if (!k || e.ctrlKey || e.metaKey || e.altKey) return; if (list.contains(e.target) && e.code.startsWith('Arrow')) return; keys.add(k); if (k !== 'run') { e.preventDefault(); if (mode === 'walk') hideHelp(); } }); addEventListener('keyup', e => keys.delete(KEY[e.code])); addEventListener('blur', () => keys.clear());
const pts = new Map(); let pinch = 0;
view.addEventListener('pointerdown', e => { view.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); list.classList.remove('open'); });
view.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); if (mode === 'over') { if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; } orb.yaw += dx * .35; orb.pitch = Math.min(88, Math.max(8, orb.pitch + dy * .25)); } else { const k = 74 / innerHeight * (coarse ? 1.5 : 1.25); me.h -= dx * k; me.p = Math.min(80, Math.max(-80, me.p + dy * k)); } });
for (const t of ['pointerup', 'pointercancel']) view.addEventListener(t, e => { pts.delete(e.pointerId); pinch = 0; });
const zoom = k => orb.d = Math.min(150, Math.max(26, orb.d * k)); view.addEventListener('wheel', e => { e.preventDefault(); if (mode === 'over') zoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .0025)); else { const a = me.h * D2R, d = Math.max(-1.5, Math.min(1.5, -e.deltaY * .012)); step(Math.sin(a) * d, -Math.cos(a) * d); } }, { passive: false });
{ const s = $('stick'), k = s.firstElementChild, mv = e => { const b = s.getBoundingClientRect(); let x = (e.clientX - b.left - b.width / 2) / 44, y = (e.clientY - b.top - b.height / 2) / 44; const d = Math.hypot(x, y); if (d > 1) x /= d, y /= d; stick.x = x; stick.y = y; k.style.transform = `translate(${x * 44}px,${y * 44}px)`; hideHelp(); }, up = () => { stick.x = stick.y = 0; k.style.transform = ''; }; let on = false; s.onpointerdown = e => { on = true; s.setPointerCapture(e.pointerId); mv(e); }; s.onpointermove = e => on && mv(e); s.onpointerup = s.onpointercancel = () => { on = false; up(); }; }

/* frame */
const doorA = S.doors.map(() => 0); let curRoom, fanT = 0;
function update(dt) {
  if (mode === 'walk') { const t = (keys.has('tr') ? 1 : 0) - (keys.has('tl') ? 1 : 0); me.h += t * 95 * dt; let f = (keys.has('f') ? 1 : 0) - (keys.has('b') ? 1 : 0) - stick.y, s = (keys.has('r') ? 1 : 0) - (keys.has('l') ? 1 : 0) + stick.x; const n = Math.hypot(f, s); if (n > .05) { const v = (keys.has('run') ? 13 : 7) * dt / Math.max(1, n), a = me.h * D2R; step((Math.sin(a) * f + Math.cos(a) * s) * v, (-Math.cos(a) * f + Math.sin(a) * s) * v); } }
  eyeZ += (me.z + EYE - eyeZ) * Math.min(1, dt * 11);
  let moved = false; S.doors.forEach((d, i) => { const near = mode === 'over' || Math.hypot(d.cx - me.x, d.cy - me.y) < 5.2 && Math.abs(d.z - me.z) < 2.5, to = near ? 1 : 0, a = doorA[i]; if (a !== to) { doorA[i] = Math.abs(to - a) < .004 || still ? to : a + (to - a) * Math.min(1, dt * 4.5); moved = true; for (const m of movers.door[i]) m.rotation.y = d.dir * doorA[i] * 1.5; } }); if (moved)
  if (!still) { fanT += dt * 5; for (const f of movers.fan) for (const m of f) m.rotation.y = fanT; }
  if (mode === 'walk') { cam.fov = innerWidth < innerHeight ? 84 : 76; cam.position.copy(W3(me.x, me.y, eyeZ)); cam.rotation.set(me.p * D2R, -me.h * D2R, 0, 'YXZ'); }
  else { cam.fov = 38; const a = orb.yaw * D2R, p = orb.pitch * D2R, d = orb.d * Math.max(1, 1.55 * (innerHeight / innerWidth) / 1.9), t = W3(15, 20, floorShown * 10 + 2); cam.position.set(t.x + Math.sin(a) * Math.cos(p) * d, t.y + Math.sin(p) * d, t.z + Math.cos(a) * Math.cos(p) * d); cam.lookAt(t); }
  const r = mode === 'over' ? 0 : roomAt() || null, key = mode === 'over' ? 'o' + floorShown : r; ev += ((mode === 'over' ? -.55 : EV(r)) - ev) * Math.min(1, dt * 3); R.toneMappingExposure = 2 ** ev;
  if (key !== curRoom) { curRoom = key; look(mode === 'over' ? null : r); $('rname').textContent = mode === 'over' ? LV[floorShown] : r ? r.name : 'Front of house'; $('rsize').textContent = mode === 'over' ? floorShown === 2 ? '30\' × 40\' plot, whole house' : '30\' × 40\' plot, floors above lifted off' : r ? LV[r.lvl] + ', ' + r.size : '30\' × 40\' plot, road side'; for (const [k, b] of btn) b.toggleAttribute('aria-current', false), k === r && b.setAttribute('aria-current', 'true'); }
}
const v3 = new THREE.Vector3();
function render() { const w = innerWidth, h = innerHeight; if (render.w !== w || render.h !== h) { render.w = w; render.h = h; R.setSize(w, h, false); } cam.aspect = w / h; cam.updateProjectionMatrix(); sky.position.copy(cam.position); R.render(scene, cam); drawMap();
  if (mode === 'over') for (const r of S.rooms) if (r.lvl === floorShown) { v3.copy(W3((r.r[0] + r.r[2]) / 2 + (r.name === 'Toilet 1' ? -1.4 : r.name === 'Toilet 2' ? 1.4 : 0), (r.r[1] + r.r[3]) / 2 + (r.name.startsWith('Master') ? 3 : 0), r.lvl * 10 + 3)).project(cam); r.label.style.transform = `translate(${(v3.x + 1) / 2 * w}px,${(1 - v3.y) / 2 * h}px) translate(-50%,-50%)`; } }
const house = { me, orb, S, step, ground, setMode, go, update, render, paused: false, get mode() { return mode; }, set floor(l) { floorShown = l; showFloors(); }, snapEye() { eyeZ = me.z + EYE; } }; window.house = house;
function frame(t) { const dt = Math.min(.05, (t - last) / 1000 || 0); last = t; if (!house.paused) { update(dt); render(); } requestAnimationFrame(frame); }
function start(d) { if (d.me) { Object.assign(me, d.me); seen.walk = 1; eyeZ = me.z + EYE; } setMode('walk'); if (d.mode === 'over') { setMode('over'); floorShown = d.floor; showFloors(); } $('load').hidden = true; requestAnimationFrame(frame); }
await Promise.all(waits); start({});
{ const q = new URLSearchParams(location.search), r = S.rooms.find(r => r.lvl === +q.get('floor') && r.name === q.get('room')); if (r) { go(r); house.snapEye(); } }
