import * as THREE from './walk/three.module.min.js';
const $ = s => document.querySelector(s), H = window.HOUSE, D = window.HOUSE_DATA, el = (t, c, h = '') => { const e = document.createElement(t); if (c) e.className = c; e.innerHTML = h; return e; };
const FL = [{ id: 'f0', tab: 'Ground', name: 'Ground floor', sub: 'Living, kitchen, two bedrooms' }, { id: 'f1', tab: 'First', name: 'First floor', sub: 'Lounge, study, two bedrooms' }, { id: 'f2', tab: 'Terrace', name: 'Terrace', sub: 'Lounge, bar, swing, fire bowl' }];
const VIEWS = ['home', 'f0', 'f1', 'f2', 'explore'], calm = matchMedia('(prefers-reduced-motion:reduce)').matches, touch = matchMedia('(hover:none)').matches;
const portrait = () => innerWidth / innerHeight < .8, stage = $('#stage'), scene = $('#scene'), film = $('#film'), card = $('#card'), spots = $('#spots'), faces = $('#faces');
let view = 'home', T = 1, busy = false, chosen = -1;
const tod = () => T > .5 ? 'night' : 'day', rooms = D.rooms, room = n => rooms.find(r => r.n === n);
document.title = H.name; $('#brand b').textContent = H.name; $('#brand span').textContent = H.tagline;

/* ---------- where pictures sit on the screen ---------- */
const small = () => innerWidth <= 820;
function place(v) { // -> scale and offset that turn picture pixels into screen pixels
  const W = innerWidth, Q = innerHeight;
  if (v[0] === 'f') { const [w, h] = D.size.plan, ft = w / 108, top = small() ? 122 : 78, bot = small() ? 138 : 84, s = Math.min((Q - top - bot) / (45 * ft), (W - (small() ? 20 : 60)) / (32.5 * ft)); return { w, h, s, x: W / 2 - w / 2 * s, y: top + (Q - top - bot) / 2 - (h / 2 + .6 * ft) * s, ft }; }
  const [w, h] = D.size[picture(v)], s = Math.max(W / w, Q / h), f = D.focus[picture(v)]; return { w, h, s, x: Math.min(0, Math.max(W - w * s, W / 2 - f[0] * w * s)), y: Math.min(0, Math.max(Q - h * s, Q * f[2] - f[1] * h * s)) };
}
const picture = v => v[0] === 'f' ? 'plan' + v[1] : v === 'home' ? (portrait() ? 'heroP' : 'hero') : (portrait() ? 'exploreP' : 'explore');
const lays = {};
function layer(v) {
  const p = picture(v); if (lays[p]) return lays[p];
  const d = el('div', 'lay' + (v[0] === 'f' ? ' plan' : '')), a = new Image(), b = new Image(); a.alt = b.alt = ''; a.draggable = b.draggable = false; d.append(a, b); scene.append(d);
  const l = lays[p] = { d, a, b, v }; const get = (i, k) => l[k] ||= new Promise(r => { i.onload = i.onerror = () => r(); i.src = `img/${k}/${p}.webp`; });
  l.need = k => get(k === 'day' ? a : b, k); return l;
}
function light() {
  for (const l of Object.values(lays)) l.b.style.opacity = l.day ? T : 1;
  $('#glow').style.opacity = Math.max(0, 1 - Math.abs(T - .55) / .45) * (view[0] === 'f' ? .4 : .55); const m = T < .55 ? 600 + T / .55 * 495 : 1095 + (T - .55) / .45 * 150, h = Math.floor(m / 60), q = Math.round((m % 60) / 5) * 5, hh = q === 60 ? h + 1 : h; $('#tl').textContent = `${(hh + 11) % 12 + 1}:${String(q % 60).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}`; $('#t').setAttribute('aria-valuetext', $('#tl').textContent); if (look) look.setTime(T); $('#sun').textContent = T > .5 ? 'See by day' : 'See by night';
}
function fit() {
  for (const l of Object.values(lays)) { const p = place(l.v); if (picture(l.v) !== Object.keys(lays).find(k => lays[k] === l)) continue; l.d.style.width = p.w + 'px'; l.d.style.height = p.h + 'px'; l.d.style.transform = `translate(${p.x}px,${p.y}px) scale(${p.s})`; }
  overlay();
}
function overlay() {
  spots.textContent = ''; faces.textContent = ''; card.hidden = true; chosen = -1; const p = place(view), X = q => p.x + q[0] * p.w * p.s, Y = q => p.y + q[1] * p.h * p.s;
  if (view === 'home') D.faces[picture(view)].forEach((polys, i) => { const g = document.createElementNS('http://www.w3.org/2000/svg', 'g'); for (const poly of polys) { const e = document.createElementNS('http://www.w3.org/2000/svg', 'polygon'); e.setAttribute('points', poly.map(q => X(q) + ',' + Y(q)).join(' ')); g.append(e); }
    const show = () => { choose(i); }; g.onpointerenter = e => e.pointerType !== 'touch' && show(); g.onpointerleave = e => e.pointerType !== 'touch' && !e.relatedTarget?.closest?.('#card') && choose(-1); g.onclick = e => { if (touch && chosen !== i) show(); else go('f' + i); }; faces.append(g); });
  else (view === 'explore' ? D.marks[picture(view)] : rooms.filter(r => 'f' + r.l === view).map(r => [r.n, r.p])).forEach(([n, q]) => { const r = room(n), b = el('button', 'spot', `<span>${n}</span>`); b.style.transform = `translate(${X(q)}px,${Y(q)}px)`; b.dataset.n = n; b.setAttribute('aria-label', `${r.name}, open 360 degree view`); b.onclick = () => open(r);
    const on = () => { mark(n); if (view !== 'explore') tip(r, X(q), Y(q)); }, off = () => { mark(); card.hidden = true; }; if (!touch) { b.onpointerenter = on; b.onpointerleave = off; } b.onfocus = () => b.matches(':focus-visible') && on(); b.onblur = off; spots.append(b); });
}
const mark = n => document.querySelectorAll('[data-n]').forEach(e => e.classList.toggle('on', e.dataset.n === n));
function choose(i) { // light up one floor of the house and show its card
  chosen = i; [...faces.children].forEach((g, k) => g.classList.toggle('on', k === i)); if (i < 0) { card.hidden = true; return; }
  const b = faces.children[i].getBoundingClientRect(); fill(`img/${tod()}/plan${i}-s.webp`, FL[i].name, FL[i].sub, false); card.onclick = e => { e.preventDefault(); go('f' + i); }; const w = 236, h = card.offsetHeight || 220; let x = b.right + 14, y = b.top + b.height / 2 - h / 2; if (x + w > innerWidth - 10) { x = small() ? innerWidth / 2 - w / 2 : innerWidth - w - 14; if (small()) y = b.top - h - 10 > 116 ? b.top - h - 10 : b.bottom + 10; } card.style.transform = `translate(${x}px,${Math.max(small() ? 116 : 76, Math.min(innerHeight - h - 90, y))}px)`;
}
function fill(src, a, b, t) { card.classList.toggle('tip', t); card.hidden = false; card.querySelector('img').src = src; card.querySelector('b').textContent = a; card.querySelector('small').textContent = b; card.tabIndex = t ? -1 : 0; }
function tip(r, x, y) { fill(`img/${tod()}/r${r.n}-s.webp?v=2`, r.name, r.sub, true); const h = card.offsetHeight; card.style.transform = `translate(${x + 30 + 236 > innerWidth ? x - 266 : x + 30}px,${Math.max(74, Math.min(innerHeight - h - 84, y - h / 2))}px)`; }
card.onpointerleave = e => e.pointerType !== 'touch' && !card.classList.contains('tip') && !e.relatedTarget?.closest?.('#faces') && choose(-1);

/* ---------- moving between views: the floors lift apart on film ---------- */
const clip = (a, b) => { const f = v => v === 'home' ? 'h' : v[0] === 'f' ? v[1] : null, x = f(a), y = f(b); if (!x || !y) return null; const n = [x + y, y + x].find(k => D.clips.includes(k)); return n && n + (n === x + y ? '' : '_r'); };
const src = c => `vid/${tod()}/${c}.mp4`, clips = {};
const load = c => clips[src(c)] ||= fetch(src(c)).then(r => r.ok ? r.blob() : Promise.reject()).then(b => URL.createObjectURL(b)).catch(() => null);
const wait = ms => new Promise(r => setTimeout(r, ms)), soon = (p, ms) => Promise.race([p, wait(ms).then(() => null)]);
async function play(a, b) {
  const c = clip(a, b); if (!c || calm || portrait()) return false; const url = await soon(load(c), 2500); if (!url) return false;
  film.hidden = false; film.src = url; film.currentTime = 0; if (!await soon(new Promise(r => { film.onloadeddata = () => r(1); film.onerror = () => r(0); }), 2500)) { film.hidden = true; return false; }
  const rect = v => { const p = place(v); if (v[0] === 'f') { const s = 56 * p.ft * p.s / 720; return [p.x + p.w * p.s / 2 - 640 * s, p.y + p.h * p.s / 2 - 360 * s, s]; } const k = p.w * p.s / 1280; return [p.x, p.y, k]; }, A = rect(a), B = rect(b);
  let ended = false; const put = () => { const d = film.duration || 1, u = Math.min(1, film.currentTime / d), e = u * u * (3 - 2 * u), m = A.map((v, i) => v + (B[i] - v) * e), s = m[2]; film.style.transform = `translate(${m[0]}px,${m[1]}px) scale(${s})`; if (!ended) requestAnimationFrame(put); };
  film.style.width = '1280px'; film.style.height = '720px'; put(); film.classList.add('on'); try { await film.play(); } catch { ended = true; film.hidden = true; film.classList.remove('on'); return false; }
  await wait(350); layer(a).d.classList.remove('on'); await soon(new Promise(r => { film.onended = r; }), film.duration * 1000 + 1500); ended = true; return true;
}
async function go(v, push = true) {
  if (busy || v === view) return; busy = true; const from = view; card.hidden = true; document.body.classList.add('moving'); toggle(false); await soon(prep(v), 6000);
  const hops = v === 'explore' && from[0] === 'f' ? [from, 'home', v] : [from, v]; let shown = false;
  for (let i = 0; i + 1 < hops.length; i++) shown = await play(hops[i], hops[i + 1]) || shown;
  view = v; fit(); light(); for (const l of Object.values(lays)) l.d.classList.toggle('on', l === layer(v)); await wait(calm ? 20 : 380); film.classList.remove('on'); chrome(); overlay(); if (push) history.pushState(null, '', v === 'home' ? '#' : '#' + slug(v)); await wait(calm ? 0 : 380); film.hidden = true; film.removeAttribute('src'); document.body.classList.remove('moving'); busy = false; next();
}
const slug = v => ({ f0: 'ground', f1: 'first', f2: 'terrace', explore: 'explore' })[v], unslug = () => VIEWS.find(v => slug(v) === location.hash.slice(1).split('-')[0]) || 'home';
const prep = v => { const l = layer(v); fit1(l); return Promise.all([l.need(tod())]).then(light); };
const fit1 = l => { const p = place(l.v); l.d.style.width = p.w + 'px'; l.d.style.height = p.h + 'px'; l.d.style.transform = `translate(${p.x}px,${p.y}px) scale(${p.s})`; };
async function next() { // quietly fetch what may be needed next
  await wait(300); const v = view, k = tod(); await layer(v).need(k === 'day' ? 'night' : 'day'); light(); if (navigator.connection?.saveData) return;
  for (const w of VIEWS) { if (view !== v) return; if (w !== v) { await prep(w); const c = clip(v, w); if (c && !portrait() && !calm) await load(c); } }
}
function chrome() {
  document.body.dataset.view = view; [...$('#tabs').children].forEach(b => b.setAttribute('aria-current', b.dataset.v === view)); $('#explore').hidden = view !== 'explore'; $('#menu').hidden = view[0] !== 'f'; if (view[0] === 'f') { $('#menub b').textContent = FL[view[1]].tab; list(); }
}
for (const [v, t] of [['home', 'House'], ...FL.map(f => [f.id, f.tab]), ['explore', 'Explore']]) { const b = el('button', '', t); b.dataset.v = v; b.onclick = () => go(v); $('#tabs').append(b); }
$('#brand').onclick = () => go('home');
function toggle(o) { $('#menul').hidden = !o; $('#menub').setAttribute('aria-expanded', o); }
$('#menub').onclick = () => toggle($('#menul').hidden);
function list() { const m = $('#menul'); m.textContent = ''; FL.forEach((f, i) => { const b = el('button', 'fl', f.name); b.setAttribute('aria-current', f.id === view); b.onclick = () => f.id !== view && go(f.id).then(() => toggle(true)); m.append(b); if (f.id === view) for (const r of rooms.filter(r => r.l === i)) { const q = el('button', 'rm', `<span>${r.n}</span>${r.name}`); q.dataset.n = r.n; q.onclick = () => open(r); q.onpointerenter = () => mark(r.n); q.onpointerleave = () => mark(); m.append(q); } }); }
for (const n of D.picks) { const r = room(n), b = el('button', '', `<img alt="" src="img/night/r${n}-s.webp?v=2"><span><b>${r.name}</b><small>${r.sub}</small></span>`); b.dataset.n = n; b.onclick = () => open(r); b.onpointerenter = () => mark(n); b.onpointerleave = () => mark(); $('#cards').append(b); }
{ const a = el('a', '', '<img alt="" src="img/night/hero-s.webp"><span><b>Walk inside</b><small>Move freely in 3D</small></span>'); a.href = 'walk/index.html'; $('#cards').append(a); }
$('#t').oninput = e => { T = e.target.value / 100; Promise.all([layer(view).need('day'), layer(view).need('night')]).then(light); light(); };

/* ---------- 360 degree room ---------- */
let look = null, here = null; const dlg = $('#room');
function viewer() {
  const cv = $('#look canvas'), g = new THREE.WebGLRenderer({ canvas: cv, antialias: false }); g.outputColorSpace = THREE.LinearSRGBColorSpace; const cam = new THREE.PerspectiveCamera(70, 1, .1, 10), sc = new THREE.Scene(), one = new THREE.DataTexture(new Uint8Array([13, 10, 8, 255]), 1, 1); one.needsUpdate = true;
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { a: { value: one }, b: { value: one }, t: { value: 1 } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 d;uniform sampler2D a,b;uniform float t;void main(){vec3 n=normalize(d);vec2 u=vec2(.5+atan(n.x,-n.z)/6.2831853,.5+asin(clamp(n.y,-1.,1.))/3.14159265);vec4 p=textureLod(a,u,0.),q=textureLod(b,u,0.);float w=1.-abs(t-.55)/.45;vec3 c=mix(p.rgb,q.rgb,t);c*=mix(vec3(1.),vec3(1.06,.97,.9),clamp(w,0.,1.));gl_FragColor=vec4(c,1.);}' });
  sc.add(new THREE.Mesh(new THREE.SphereGeometry(5, 48, 24), m)); let yaw = 0, pit = -4, vy = 0, vp = 0, idle = 0, fov = 72, run = false, last = 0, tgt = 1, tok = 0; const keys = new Set(), ld = new THREE.ImageLoader(), P = new Map();
  const tex = async u => { const i = await ld.loadAsync(u), mx = g.capabilities.maxTextureSize; let s = i; if (i.width > mx) { s = document.createElement('canvas'); s.width = mx; s.height = mx / 2; s.getContext('2d').drawImage(i, 0, 0, mx, mx / 2); } const t = new THREE.Texture(s); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  function draw(now) { if (!run) return; requestAnimationFrame(draw); const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; const w = cv.clientWidth, h = cv.clientHeight, pr = Math.min(devicePixelRatio, 2); if (cv.width !== Math.round(w * pr) || cv.height !== Math.round(h * pr)) { g.setPixelRatio(pr); g.setSize(w, h, false); }
    if (keys.has('ArrowLeft')) vy = -55; if (keys.has('ArrowRight')) vy = 55; if (keys.has('ArrowUp')) vp = 40; if (keys.has('ArrowDown')) vp = -40; if (!P.size) { yaw += vy * dt; pit += vp * dt; vy *= Math.exp(-4 * dt); vp *= Math.exp(-4 * dt); if ((idle += dt) > 2.5 && !calm) yaw += 4 * dt * Math.min(1, idle - 2.5); } pit = Math.max(-75, Math.min(75, pit)); yaw = (yaw + 360) % 360;
    const vfov = w / h > 1.2 ? fov * .82 : Math.min(88, fov * 1.15); cam.fov = vfov; cam.aspect = w / h; cam.updateProjectionMatrix(); const a = yaw * Math.PI / 180, b = pit * Math.PI / 180; cam.lookAt(Math.sin(a) * Math.cos(b), Math.sin(b), -Math.cos(a) * Math.cos(b)); m.uniforms.t.value += (tgt - m.uniforms.t.value) * Math.min(1, dt * 6); g.render(sc, cam); $('#deg').textContent = Math.round(yaw) % 360 + '°'; $('#cone').setAttribute('transform', `rotate(${yaw})`); }
  cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); vy = vp = 0; idle = -4; }; cv.onpointerup = cv.onpointercancel = e => P.delete(e.pointerId);
  cv.onpointermove = e => { const p = P.get(e.pointerId); if (!p) return; idle = -4; const dx = e.clientX - p[0], dy = e.clientY - p[1]; if (P.size === 2) { const o = [...P].find(([k]) => k !== e.pointerId)[1], d0 = Math.hypot(p[0] - o[0], p[1] - o[1]), d1 = Math.hypot(e.clientX - o[0], e.clientY - o[1]); fov = Math.max(38, Math.min(90, fov * d0 / Math.max(1, d1))); } else { const k = cam.fov / cv.clientHeight; yaw = (yaw - dx * k + 360) % 360; pit += dy * k; vy = vy * .6 - dx * k * 24; vp = vp * .6 + dy * k * 24; } P.set(e.pointerId, [e.clientX, e.clientY]); };
  cv.onwheel = e => { e.preventDefault(); fov = Math.max(38, Math.min(90, fov * Math.exp(e.deltaY * .001))); }; cv.onkeydown = e => { if (e.key.startsWith('Arrow')) { e.preventDefault(); e.stopPropagation(); keys.add(e.key); idle = -4; } }; cv.onkeyup = e => keys.delete(e.key); cv.onblur = () => keys.clear();
  const free = () => { for (const k of 'ab') if (m.uniforms[k].value !== one) { m.uniforms[k].value.dispose(); m.uniforms[k].value = one; } };
  return { setTime(t) { tgt = t; }, stop() { run = false; tok++; free(); }, get yaw() { return yaw; }, set yaw(v) { yaw = v; idle = -9; },
    async show(r) { const my = ++tok; const wt = $('#wait'); wt.textContent = 'Loading the room'; wt.style.opacity = 1; free(); yaw = r.h; pit = -5; vy = vp = 0; fov = 72; idle = 0; if (!run) { run = true; requestAnimationFrame(draw); } const k = tod(), o = k === 'day' ? 'night' : 'day', slot = q => q === 'day' ? 'a' : 'b'; try { const t = await tex(`img/${k}/r${r.n}.webp?v=2`); if (my !== tok) return t.dispose(); m.uniforms.a.value = m.uniforms.b.value = t; m.uniforms.t.value = tgt; wt.style.opacity = 0; const t2 = await tex(`img/${o}/r${r.n}.webp?v=2`); if (my !== tok) return t2.dispose(); m.uniforms[slot(o)].value = t2; } catch { if (my === tok && wt.style.opacity !== '0') wt.textContent = 'This room could not be loaded. Check your connection and try again.'; } } };
}
function open(r) {
  if (!r || busy) return; here = r; card.hidden = true; if (!dlg.open) dlg.showModal(); $('#rn').textContent = r.name; $('#rs').textContent = r.sub; $('#rf').textContent = `${FL[r.l].name}, room ${r.n}`; $('#walk').href = `walk/index.html?floor=${r.l}&room=${encodeURIComponent(r.walk || r.name)}`; look ||= viewer(); look.setTime(T); look.show(r); $('#look canvas').focus({ preventScroll: true }); history.replaceState(null, '', '#' + slug('f' + r.l) + '-' + r.n);
}
const step = d => { const l = rooms.filter(r => r.l === here.l), i = l.indexOf(here); open(l[(i + d + l.length) % l.length]); };
$('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1); $('#close').onclick = () => dlg.close(); dlg.onclose = () => { look?.stop(); here = null; history.replaceState(null, '', view === 'home' ? '#' : '#' + slug(view)); }; dlg.onclick = e => { if (e.target === dlg) dlg.close(); };
$('#full').onclick = () => document.fullscreenElement ? document.exitFullscreen() : dlg.requestFullscreen?.(); if (!dlg.requestFullscreen) $('#full').hidden = true;
$('#sun').onclick = () => { T = T > .5 ? 0 : 1; $('#t').value = T * 100; Promise.all([layer(view).need('day'), layer(view).need('night')]).then(light); light(); };

/* ---------- visit request ---------- */
const vis = $('#visit'), form = vis.querySelector('form'); { const d = new Date(Date.now() + 864e5); form.d.value = form.d.min = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
$('#vp').textContent = H.whatsapp || !H.email ? 'This opens WhatsApp with your request ready to send.' : 'This opens your email app with your request ready to send.';
$('#book').onclick = $('#book2').onclick = () => { form.m.value = here ? `I would like to see the ${here.name.toLowerCase()} (${FL[here.l].name.toLowerCase()}).` : ''; if (document.fullscreenElement) document.exitFullscreen(); vis.showModal(); }; $('#vx').onclick = () => vis.close();
form.onsubmit = () => { const t = `Hello, I would like to visit ${H.name}.\nName: ${form.n.value}\nDate: ${form.d.value}\nTime: ${form.h.value}${form.m.value ? '\n' + form.m.value : ''}`, wa = H.whatsapp.replace(/\D/g, ''); window.open(!wa && H.email ? `mailto:${H.email}?subject=${encodeURIComponent('Visit request: ' + H.name)}&body=${encodeURIComponent(t)}` : `https://wa.me/${wa}?text=${encodeURIComponent(t)}`, !wa && H.email ? '_self' : '_blank', 'noopener'); };

/* ---------- start ---------- */
addEventListener('resize', async () => { const l = layer(view); await l.need(tod()); for (const k of Object.values(lays)) k.d.classList.toggle('on', k === l); fit(); light(); });
addEventListener('popstate', () => { if (dlg.open) dlg.close(); go(unslug(), false); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !document.querySelector('dialog[open]') && view !== 'home') go('home'); });
{ const n = location.hash.split('-')[1]; view = unslug(); const l = layer(view); await l.need(tod()); light(); fit(); l.d.classList.add('on'); chrome(); overlay(); if (n && room(n)) open(room(n)); next(); }
window.app = { go, open, get busy() { return busy; }, get view() { return view; }, get look() { return look; } };
