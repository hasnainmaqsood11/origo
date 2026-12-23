import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { muscles, muscle, bone, type Muscle } from '@/lib/content';

type Uniforms = Record<'uPull' | 'uMove' | 'uAmp' | 'uGhost' | 'uHover' | 'uTime' | 'uFlow', { value: number }> & { uOut: { value: T.Vector3 } };
type Part = { m: Muscle; mesh: T.Mesh; mat: T.MeshStandardMaterial; u: Uniforms; out: T.Vector3; op: number; move: number; ghost: number };
export type Pick = { kind: 'muscle' | 'bone'; id: string } | null;
export type Label = { id: string; x: number; y: number; show: boolean };
export type ViewName = 'front' | 'back' | 'left' | 'right';
type Opts = { base?: string; interactive?: boolean; onPick?: (p: Pick) => void; onHover?: (p: Pick, x: number, y: number) => void; onProgress?: (f: number) => void; onLabels?: (l: Label[]) => void };

const UNPAIRED = new Set(['diaphragm', 'transverse-arytenoid', 'external-anal-sphincter', 'orbicularis-oris', 'procerus']);
const ease = (t: number) => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const damp = (a: number, b: number, k: number, dt: number) => Math.abs(b - a) < .002 ? b : a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

const VERT_HEAD = `attribute vec2 _fiber; attribute vec3 _axis; uniform float uPull,uMove,uAmp; uniform vec3 uOut; varying vec2 vFiber; varying vec3 vAxis,vObj;\n#include <common>`;
const VERT_BODY = `#include <begin_vertex>
 vFiber=_fiber; vAxis=_axis; vObj=position; float belly=sin(3.14159*clamp(_fiber.y,0.,1.))*(1.-_fiber.x);
 transformed+=normal*belly*uPull*uAmp;
 transformed+=vec3(position.x<=0.?uOut.x:-uOut.x,uOut.y,uOut.z)*uMove;`;
const FRAG_HEAD = `uniform float uGhost,uHover,uTime,uFlow; varying vec2 vFiber; varying vec3 vAxis,vObj;
 float h31(vec3 p){p=fract(p*.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
 float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
#include <common>`;
const FRAG_BODY = `#include <color_fragment>
 { vec3 ax=normalize(vAxis+vec3(1e-5)); float al=dot(vObj,ax); vec3 q=(vObj-ax*al)*620.+ax*al*34.;
   float fade=1.-smoothstep(.25,1.1,length(fwidth(q))); float s=mix(.5,vn(q)*.65+vn(q*2.3)*.35,fade);
   float ten=smoothstep(.25,.85,vFiber.x+(s-.5)*.35);
   vec3 flesh=diffuseColor.rgb*(.72+.56*s); vec3 tendon=vec3(.86,.80,.66)*(.86+.22*s);
   diffuseColor.rgb=mix(flesh,tendon,ten);
   float wave=smoothstep(.16,.0,abs(fract(vFiber.y-uTime*.55)-.5))*uFlow*(1.-ten); diffuseColor.rgb+=vec3(.42,.12,.07)*wave;
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.60,.70,.655),uGhost*.75); diffuseColor.rgb+=vec3(.10,.05,.03)*uHover;
   float ndv=abs(dot(normalize(vViewPosition),normalize(vNormal))); diffuseColor.rgb*=mix(.42,1.,smoothstep(.02,.72,ndv)); }`;

export class WebGLMissing extends Error {}

export class BodyViewer {
  private r: T.WebGLRenderer; private scene = new T.Scene(); private cam = new T.PerspectiveCamera(28, 1, .05, 30); private ctl: OrbitControls;
  private parts = new Map<string, Part>(); private bones = new Map<string, T.Mesh>(); private att = new Map<string, T.Mesh>(); private conn?: T.Mesh; private connOp = 1;
  private boneMat = new T.MeshStandardMaterial({ color: 0xe9e0c9, roughness: .72 }); private boneHot = new T.MeshStandardMaterial({ color: 0xf3c65a, roughness: .6 });
  private raf = 0; private dirty = true; private last = 0; private time = 0; private alive = true; private ro: ResizeObserver; private io: IntersectionObserver; private seen = true;
  private peel = 0; private peelNow = 0; private spread = 0; private spreadNow = 0; private sel: string | null = null; private selBone: string | null = null; private hot: string | null = null; private alone = false; private showAtt = true; private hidden = new Set<string>(); private pulling = false; private pull = 0; private hover: string | null = null;
  private glide: { t: number; d: number; a: T.Vector3; b: T.Vector3; sa: T.Spherical; sb: T.Spherical } | null = null; private attWait: Promise<void> | null = null; private spin = false; private still = false; private w = 1; private h = 1;

  constructor(private el: HTMLElement, private o: Opts = {}) {
    const canvas = document.createElement('canvas');
    try { this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch { throw new WebGLMissing('WebGL is not available'); }
    canvas.style.cssText = 'display:block;width:100%;height:100%;touch-action:' + (o.interactive === false ? 'pan-y' : 'none'); canvas.setAttribute('aria-hidden', 'true'); el.appendChild(canvas);
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.r.setPixelRatio(Math.min(devicePixelRatio, innerWidth < 800 ? 1.6 : 2)); this.r.toneMapping = T.NeutralToneMapping; this.r.toneMappingExposure = 1.08;
    this.scene.add(new T.HemisphereLight(0xf4fbf6, 0x4e6a5e, 1.55));
    const key = new T.DirectionalLight(0xfff3e2, 2.5); key.position.set(-1.4, 2.2, 2.4); const rim = new T.DirectionalLight(0xd5f0e4, 1.5); rim.position.set(1.8, 1, -2.2); const rig = new T.Group(); rig.add(key, rim, key.target, rim.target); this.cam.add(rig); this.scene.add(this.cam); rig.position.set(0, 0, 0);
    this.ctl = new OrbitControls(this.cam, canvas); Object.assign(this.ctl, { enableDamping: true, dampingFactor: .09, enablePan: true, minDistance: .18, maxDistance: 6, rotateSpeed: .8, enabled: o.interactive !== false });
    this.cam.position.set(0, .95, 4.3); this.ctl.target.set(0, .86, -.02);
    this.ctl.addEventListener('change', () => { this.dirty = true; }); this.ctl.addEventListener('start', () => { this.glide = null; this.spin = false; });
    if (o.interactive !== false) this.bindPointer(canvas);
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(el); this.io = new IntersectionObserver(e => { this.seen = e[0].isIntersecting; if (this.seen) this.wake(); }); this.io.observe(el);
    canvas.addEventListener('webglcontextlost', e => e.preventDefault()); canvas.addEventListener('webglcontextrestored', () => { this.dirty = true; this.wake(); });
    this.resize(); this.wake();
  }

  async load() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); const base = this.o.base ?? '/models/'; const got: Record<string, number> = {}; const size: Record<string, number> = { muscles: 2.48e6, skeleton: .9e6, connective: .07e6 };
    const one = (n: string) => new Promise<T.Group>((res, rej) => loader.load(`${base}${n}.glb`, g => { got[n] = size[n]; res(g.scene); }, e => { got[n] = Math.min(e.loaded, size[n] ?? 1); this.o.onProgress?.(Object.keys(size).reduce((s, k) => s + (got[k] ?? 0), 0) / 3.45e6); }, rej));
    const [mu, sk, co] = await Promise.all([one('muscles'), one('skeleton'), one('connective')]); if (!this.alive) return;
    sk.updateMatrixWorld(true); sk.traverse(n => { const x = n as T.Mesh; if (x.isMesh) { const id = x.name || x.parent!.name; const m = new T.Mesh(this.bake(x), this.boneMat); m.name = id; this.bones.set(id, m); this.scene.add(m); } });
    const base0 = new T.Color(0x8a2a24), alt = new T.Color(0xa5483d);
    mu.updateMatrixWorld(true); mu.traverse(n => { const x = n as T.Mesh; if (!x.isMesh) return; const id = x.name || x.parent!.name, m = muscle(id); if (!m) return;
      let hsh = 0; for (const ch of id) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
      const u: Uniforms = { uPull: { value: 0 }, uMove: { value: 0 }, uAmp: { value: Math.min(.016, Math.min(...m.s) * .16) }, uGhost: { value: 0 }, uHover: { value: 0 }, uTime: { value: 0 }, uFlow: { value: 0 }, uOut: { value: new T.Vector3() } };
      const mat = new T.MeshStandardMaterial({ color: base0.clone().lerp(alt, (hsh % 100) / 100), roughness: .58, side: T.DoubleSide });
      mat.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', VERT_HEAD).replace('#include <begin_vertex>', VERT_BODY); s.fragmentShader = s.fragmentShader.replace('#include <common>', FRAG_HEAD).replace('#include <color_fragment>', FRAG_BODY); }; mat.customProgramCacheKey = () => 'origo-muscle';
      const mesh = new T.Mesh(this.bake(x), mat); mesh.name = id; mesh.frustumCulled = false; this.scene.add(mesh);
      const out = this.outward(m, .4); if (UNPAIRED.has(id)) out.x = 0; u.uOut.value.copy(out);
      this.parts.set(id, { m, mesh, mat, u, out, op: 1, move: 0, ghost: 0 }); });
    co.updateMatrixWorld(true); co.traverse(n => { const x = n as T.Mesh; if (x.isMesh) { this.conn = new T.Mesh(this.bake(x), new T.MeshStandardMaterial({ color: 0xd9d0b4, roughness: .55, side: T.DoubleSide })); this.scene.add(this.conn); } });
    this.dirty = true; this.wake();
  }

  private bake(x: T.Mesh) { const g = x.geometry.clone(), p = g.attributes.position, f = new Float32Array(p.count * 3), v = new T.Vector3(); for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(x.matrixWorld).toArray(f, i * 3); g.setAttribute('position', new T.BufferAttribute(f, 3)); g.computeBoundingBox(); g.computeBoundingSphere(); return g; }
  /** Direction pointing out of the limb or trunk from this muscle, measured against its neighbours. */
  private outward(m: { c: number[]; layer?: number }, reach: number) {
    const c = new T.Vector3().fromArray(m.c), mean = new T.Vector3(); let n = 0;
    for (const x of muscles) { const d = Math.hypot(x.c[0] - m.c[0], (x.c[1] - m.c[1]) * .7, x.c[2] - m.c[2]); if (d < .13) { mean.x += x.c[0]; mean.z += x.c[2]; mean.y += x.c[1]; n++; } }
    mean.divideScalar(n || 1); const d = c.clone().sub(mean); d.y *= .25; d.x += m.c[0] * .22; if (d.length() < .004) d.set(m.c[0] * .4, 0, .02);
    return d.normalize().multiplyScalar(reach * (m.layer ? [1, .72, .46][m.layer - 1] : 1));
  }

  private async loadAttachments() {
    return this.attWait ??= new Promise<void>((res, rej) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).load(`${this.o.base ?? '/models/'}attachments.glb`, g => {
      g.scene.updateMatrixWorld(true); g.scene.traverse(n => { const x = n as T.Mesh; if (!x.isMesh) return; const id = x.name || x.parent!.name; const col = id.endsWith('__o') ? 0xe23a24 : 0x1f56c4, geo = this.bake(x);
        const a = new T.Mesh(geo, new T.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: .35, roughness: .5, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); const near = geo.clone(), ix = geo.index!, px = geo.attributes.position; const keep: number[] = []; for (let i = 0; i < ix.count; i += 3) if (px.getX(ix.getX(i)) <= .003) keep.push(ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)); near.setIndex(keep); const b = new T.Mesh(near, new T.MeshBasicMaterial({ color: col, transparent: true, opacity: .38, depthTest: false, depthWrite: false, side: T.DoubleSide })); b.renderOrder = 20; a.add(b); a.visible = false; this.att.set(id, a); this.scene.add(a); });
      this.syncAtt(); res(); }, undefined, e => { this.attWait = null; rej(e); })).catch(() => undefined);
  }
  private syncAtt() { for (const [k, a] of this.att) a.visible = this.showAtt && !!this.sel && k.slice(0, -3) === this.sel; this.dirty = true; this.wake(); }

  // ---- public controls
  get ready() { return this.parts.size > 0; }
  setPeel(v: number, now = false) { this.peel = v; if (now) this.peelNow = v; this.wake(); }
  setSpread(v: number) { this.spread = v; this.wake(); }
  setAlone(v: boolean) { this.alone = v; this.wake(); }
  setHidden(h: Set<string>) { this.hidden = h; this.wake(); }
  setAttachments(v: boolean) { this.showAtt = v; this.syncAtt(); }
  setPulling(v: boolean) { this.pulling = v; this.wake(); }
  setSpin(v: boolean) { this.spin = v && !this.still; this.wake(); }
  /** hot = highlight without revealing which muscle it is (quiz) */
  select(id: string | null, opt: { glide?: boolean; hot?: boolean; zoom?: number } = {}) {
    this.selBone = null; this.sel = opt.hot ? null : id; this.hot = opt.hot ? id : null; for (const b of this.bones.values()) b.material = this.boneMat;
    if (id && bone(id) && !muscle(id)) { this.sel = null; this.selBone = id; this.bones.get(id)!.material = this.boneHot; const b = bone(id)!; if (opt.glide !== false) this.focus(b.c, b.s, this.outward(b, 1), opt.zoom); }
    if (this.sel) void this.loadAttachments(); this.syncAtt(); const m = id ? muscle(id) : null; if (m && opt.glide !== false) this.focus(UNPAIRED.has(m.id) ? [0, m.c[1], m.c[2]] : m.c, m.s, this.outward(m, 1), opt.zoom); this.wake();
  }
  private focus(c: number[], s: number[], dir: T.Vector3, zoom = 1) { const rad = Math.max(.045, Math.hypot(...s) / 2); dir.y = .12; this.flyTo(new T.Vector3().fromArray(c), dir.normalize(), rad * 1.62 / Math.tan(T.MathUtils.degToRad(this.cam.fov / 2)) / Math.min(1, this.cam.aspect * 1.15) / zoom); }
  view(v: ViewName | 'reset') { const d = { front: [0, 0, 1], back: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0], reset: [0, .02, 1] }[v]; const full = v === 'reset' || !this.sel; const t = full ? new T.Vector3(0, .86, -.02) : this.ctl.target.clone(); this.flyTo(t, new T.Vector3().fromArray(d), full ? this.fullDist() : this.cam.position.distanceTo(this.ctl.target)); }
  fullDist() { return 1.0 / Math.tan(T.MathUtils.degToRad(this.cam.fov / 2)) / Math.min(1, this.cam.aspect * 1.75); }
  private flyTo(t: T.Vector3, dir: T.Vector3, dist: number) { const sa = new T.Spherical().setFromVector3(this.cam.position.clone().sub(this.ctl.target)), sb = new T.Spherical().setFromVector3(dir.clone().multiplyScalar(dist)); let dt = sb.theta - sa.theta; dt = ((dt + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; sb.theta = sa.theta + dt; this.spin = false; this.glide = { t: 0, d: this.still ? .001 : 1.05, a: this.ctl.target.clone(), b: t, sa, sb }; this.wake(); }
  zoom(f: number) { const v = this.cam.position.clone().sub(this.ctl.target); v.setLength(clamp(v.length() * f, this.ctl.minDistance, this.ctl.maxDistance)); this.cam.position.copy(this.ctl.target).add(v); this.dirty = true; this.wake(); }
  orbit(dx: number, dy: number) { const s = new T.Spherical().setFromVector3(this.cam.position.clone().sub(this.ctl.target)); s.theta += dx; s.phi = clamp(s.phi + dy, .1, 3.04); this.cam.position.setFromSpherical(s).add(this.ctl.target); this.dirty = true; this.wake(); }
  /** Direct camera for the scrolling home page. shift moves the body across the screen (-1..1). */
  pose(p: { yaw: number; pitch?: number; dist: number; target: [number, number, number]; shift?: number; lift?: number }) { this.glide = null; this.ctl.target.fromArray(p.target); this.cam.position.setFromSpherical(new T.Spherical(p.dist, Math.PI / 2 - (p.pitch ?? 0), p.yaw)).add(this.ctl.target); const sx = p.shift ?? 0, sy = p.lift ?? 0; if (sx || sy) this.cam.setViewOffset(this.w, this.h, -sx * this.w / 2, -sy * this.h / 2, this.w, this.h); else this.cam.clearViewOffset(); this.dirty = true; this.wake(); }

  // ---- picking
  private ray = new T.Raycaster();
  private hit(cx: number, cy: number): Pick {
    const b = this.r.domElement.getBoundingClientRect(); this.ray.setFromCamera(new T.Vector2((cx - b.left) / b.width * 2 - 1, -(cy - b.top) / b.height * 2 + 1), this.cam); const o0 = this.ray.ray.origin.clone(); let best = 1e9, res: Pick = null; const hits: T.Intersection[] = [];
    for (const [id, p] of this.parts) { if (p.op < .45) continue; for (const sd of p.move > .01 ? [-1, 1] : [0]) { this.ray.ray.origin.copy(o0); if (sd) this.ray.ray.origin.sub(new T.Vector3(sd < 0 ? p.out.x : -p.out.x, p.out.y, p.out.z).multiplyScalar(p.move)); hits.length = 0; p.mesh.raycast(this.ray, hits); for (const h of hits) if (h.distance < best && (!sd || Math.sign(h.point.x || -1) === sd)) { best = h.distance; res = { kind: 'muscle', id }; } } }
    this.ray.ray.origin.copy(o0); for (const [id, m] of this.bones) { hits.length = 0; m.raycast(this.ray, hits); for (const h of hits) if (h.distance < best - .001) { best = h.distance; res = { kind: 'bone', id }; } }
    return res;
  }
  private bindPointer(c: HTMLCanvasElement) {
    let x = 0, y = 0, t = 0, busy = false; c.addEventListener('pointerdown', e => { x = e.clientX; y = e.clientY; t = performance.now(); });
    c.addEventListener('pointerup', e => { if (Math.hypot(e.clientX - x, e.clientY - y) < 7 && performance.now() - t < 600) this.o.onPick?.(this.hit(e.clientX, e.clientY)); });
    c.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || e.buttons || busy || !this.o.onHover) return; busy = true; setTimeout(() => { busy = false; }, 60); const p = this.hit(e.clientX, e.clientY); const id = p?.kind === 'muscle' ? p.id : null; if (id !== this.hover) { this.hover = id; this.wake(); } c.style.cursor = p ? 'pointer' : 'grab'; this.o.onHover(p, e.clientX, e.clientY); });
    c.addEventListener('pointerleave', () => { this.hover = null; this.o.onHover?.(null, 0, 0); this.wake(); });
  }

  // ---- loop: runs only while something moves
  private wake() { if (!this.raf && this.alive && this.seen) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
  private tick = (now: number) => {
    this.raf = 0; if (!this.alive) return; const dt = Math.min(.05, (now - this.last) / 1000); this.last = now; const busy = this.step(dt) || this.dirty; if (this.dirty || busy) { this.dirty = false; this.r.render(this.scene, this.cam); this.labels(); }
    if (busy && this.seen) this.raf = requestAnimationFrame(this.tick);
  };
  private step(dt: number) {
    let busy = false; const go = (a: number, b: number, k: number) => { const n = damp(a, b, k, dt); if (n !== a) busy = true; return n; };
    if (this.glide) { const g = this.glide; g.t = Math.min(1, g.t + dt / g.d); const e = ease(g.t); this.ctl.target.lerpVectors(g.a, g.b, e); const s = new T.Spherical(T.MathUtils.lerp(g.sa.radius, g.sb.radius, e), T.MathUtils.lerp(g.sa.phi, g.sb.phi, e), T.MathUtils.lerp(g.sa.theta, g.sb.theta, e)); this.cam.position.setFromSpherical(s).add(this.ctl.target); if (g.t >= 1) this.glide = null; busy = true; }
    if (this.spin) { this.orbit(dt * .25, 0); busy = true; }
    if (this.ctl.enabled) { if (this.ctl.update(dt)) busy = true; } else this.cam.lookAt(this.ctl.target);
    this.peelNow = go(this.peelNow, this.peel, 9); this.spreadNow = go(this.spreadNow, this.spread, 7);
    const focus = this.sel ?? this.hot ?? this.selBone; if (this.pulling && !this.still) { this.time += dt; busy = true; } const want = this.pulling ? (this.still ? 1 : .5 - .5 * Math.cos(this.time * 2.4)) : 0; this.pull = this.pulling ? want : go(this.pull, 0, 8);
    for (const [id, p] of this.parts) {
      const off = clamp(this.peelNow - (p.m.layer - 1)), me = id === this.sel || id === this.hot; let op = 1 - off * off; let gh = 0;
      if (focus && !me) { gh = 1; op = Math.min(op, this.alone ? 0 : this.selBone ? .07 : .13); } if (me) op = 1; if (this.hidden.has(id) && !me) op = 0;
      p.op = go(p.op, op, 10); p.ghost = go(p.ghost, gh, 10); p.move = me ? go(p.move, 0, 9) : go(p.move, off * .55 + this.spreadNow, 14);
      const u = p.u; u.uMove.value = p.move; u.uGhost.value = p.ghost; u.uPull.value = me ? this.pull : 0; u.uFlow.value = me && this.pulling ? 1 : 0; u.uTime.value = this.time; u.uHover.value = go(u.uHover.value, id === this.hover && !me ? 1 : 0, 16);
      p.mesh.visible = p.op > .012; const see = p.op < .985; if (p.mat.transparent !== see) { p.mat.transparent = see; p.mat.needsUpdate = true; } p.mat.opacity = p.op; p.mat.depthWrite = p.op > .5;
    }
    if (this.conn) { const m = this.conn.material as T.MeshStandardMaterial; this.connOp = go(this.connOp, focus || this.hidden.size || this.spread > .02 ? 0 : 1 - clamp(this.peel * 2.5), 12); this.conn.visible = this.connOp > .01; m.transparent = this.connOp < .99; m.opacity = this.connOp; }
    return busy;
  }
  private labels() { if (!this.o.onLabels) return; const out: Label[] = []; for (const k of ['o', 'i']) { const a = this.sel && this.att.get(`${this.sel}__${k}`); if (!a || !a.visible) { out.push({ id: k, x: 0, y: 0, show: false }); continue; } const g = a.geometry; if (!g.userData.p) { const p = g.attributes.position; let bx = 0, y = 0, z = 0, n = 0; for (let i = 0; i < p.count; i++) if (p.getX(i) <= .002) { bx += p.getX(i); y += p.getY(i); z += p.getZ(i); n++; } g.userData.p = new T.Vector3(bx / (n || 1), y / (n || 1), z / (n || 1)); } const v = (g.userData.p as T.Vector3).clone().project(this.cam); out.push({ id: k, x: (v.x * .5 + .5) * this.w, y: (-v.y * .5 + .5) * this.h, show: v.z < 1 && Math.abs(v.x) < .98 && Math.abs(v.y) < .98 }); } this.o.onLabels(out); }
  private resize() { this.w = Math.max(1, this.el.clientWidth); this.h = Math.max(1, this.el.clientHeight); this.r.setSize(this.w, this.h, false); this.cam.aspect = this.w / this.h; this.cam.updateProjectionMatrix(); this.dirty = true; this.wake(); }
  dispose() { this.alive = false; cancelAnimationFrame(this.raf); this.ro.disconnect(); this.io.disconnect(); this.ctl.dispose(); this.scene.traverse(n => { const m = n as T.Mesh; if (m.isMesh) { m.geometry.dispose(); [m.material].flat().forEach(x => x.dispose()); } }); this.r.dispose(); this.r.domElement.remove(); }
}
