// Ładowane leniwie tylko na web (Card3D.web.tsx): Three.js + zdjęcie karty z DOM jako tekstura.
import * as THREE from 'three';
import { getFontEmbedCSS, toCanvas } from 'html-to-image';

export type Card3DOpts = {
  canvas: HTMLCanvasElement; front: HTMLElement; back: HTMLElement;
  w: number; h: number; pad: number; rare: boolean; delay: number;
  onFlip: () => void; onReady: () => void;
};

const VERT = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// Odblask: ukośny pas światła przesuwany przechyłem karty; złota karta dostaje do tego tęczową folię.
const FRAG = `
uniform sampler2D map; uniform vec2 tilt; uniform float holo; uniform float time; uniform float flash;
varying vec2 vUv;
vec3 hue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
void main() {
  vec4 c = texture2D(map, vUv);
  float d = dot(vUv - 0.5, normalize(vec2(1.0, -0.7))) - tilt.x * 0.9 + tilt.y * 0.6;
  float band = exp(-d * d * 60.0);
  vec3 col = c.rgb * (0.9 + 0.25 * (tilt.y + 0.3 * tilt.x));
  col += vec3(1.0, 0.98, 0.9) * band * 0.38;
  col += hue(d * 1.6 + time * 0.05) * holo * (0.05 + 0.18 * band);
  col = mix(col, vec3(1.0, 0.97, 0.85), flash);
  gl_FragColor = vec4(col, c.a);
}`;

const rounded = (w: number, h: number, r: number) => {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
};

const face = (shape: THREE.Shape, w: number, h: number) => {
  const g = new THREE.ShapeGeometry(shape, 8), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
};

const easeOutBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Rysuje kartę w 3D: odsłona z obrotem, potem karta lekko faluje i przechyla się za palcem/kursorem. Zwraca sprzątanie. */
export async function mountCard3D(o: Card3DOpts): Promise<() => void> {
  await document.fonts?.ready;
  // html-to-image nie zagląda w tekst SVG (nazwisko, ocena), więc czcionki podajemy sami: wszystkie wczytane kroje strony.
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
  for (const f of new Set([...document.fonts].map((x) => x.family))) probe.appendChild(document.createElement('span')).style.fontFamily = f;
  document.body.appendChild(probe);
  const fontEmbedCSS = await getFontEmbedCSS(probe).finally(() => probe.remove());
  const shot = (el: HTMLElement) => toCanvas(el, { pixelRatio: Math.min(3, Math.max(2, devicePixelRatio)), cacheBust: false, fontEmbedCSS,
    filter: (n) => !(n instanceof HTMLElement && n.ariaLabel?.startsWith('Obróć kartę')) }); // przycisk statystyk na zdjęciu by nie działał
  const [fc, bc] = await Promise.all([shot(o.front), shot(o.back)]);
  // kolor metalowej ramki karty = kolor krawędzi w 3D
  const px = fc.getContext('2d')!.getImageData(Math.round(fc.width * 0.02), Math.round(fc.height * 0.5), 1, 1).data;
  const edge = new THREE.Color(px[0] / 255, px[1] / 255, px[2] / 255);

  const r = new THREE.WebGLRenderer({ canvas: o.canvas, alpha: true, antialias: true });
  r.outputColorSpace = THREE.LinearSRGBColorSpace; // tekstury z DOM są już w sRGB: przepuszczamy kolory bez zmian
  r.setPixelRatio(Math.min(2, devicePixelRatio));
  const cw = o.w + 2 * o.pad, ch = o.h + 2 * o.pad;
  r.setSize(cw, ch, false);
  const fov = 30, cam = new THREE.PerspectiveCamera(fov, cw / ch, 1, 5000);
  cam.position.z = ch / 2 / Math.tan((fov * Math.PI) / 360);
  const scene = new THREE.Scene();

  const tex = (c: HTMLCanvasElement) => {
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = r.capabilities.getMaxAnisotropy(); return t;
  };
  const uni = () => ({ tilt: { value: new THREE.Vector2() }, holo: { value: 0 }, time: { value: 0 }, flash: { value: 0 } });
  const fu = { ...uni(), map: { value: tex(fc) }, holo: { value: o.rare ? 1 : 0 } }, bu = { ...uni(), map: { value: tex(bc) } };
  const mat = (u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true });
  const depth = Math.max(2, o.w * 0.025), rad = 12, shape = rounded(o.w, o.h, rad);

  const card = new THREE.Group();
  const front = new THREE.Mesh(face(shape, o.w, o.h), mat(fu)); front.position.z = depth / 2 + 0.05;
  const back = new THREE.Mesh(face(shape, o.w, o.h), mat(bu)); back.rotation.y = Math.PI; back.position.z = -depth / 2 - 0.05;
  const sideG = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 8 }); sideG.translate(0, 0, -depth / 2);
  const side = new THREE.Mesh(sideG, [new THREE.MeshBasicMaterial({ color: 0x050d09 }), new THREE.MeshBasicMaterial({ color: edge.multiplyScalar(0.8) })]);
  card.add(side, front, back);
  scene.add(card);

  // Iskry przy odsłonie złotej karty.
  const N = o.rare ? 60 : 0, sparkG = new THREE.BufferGeometry(), dir: THREE.Vector3[] = [];
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) { const a = Math.random() * Math.PI * 2, s = 0.6 + Math.random() * 0.8; dir.push(new THREE.Vector3(Math.cos(a) * s, Math.sin(a) * s, Math.random() * 0.6)); }
  sparkG.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const sparkM = new THREE.PointsMaterial({ color: 0xfff2b0, size: o.w * 0.035, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  if (N) scene.add(new THREE.Points(sparkG, sparkM));

  // Przechył za kursorem/palcem (miękko dociągany), bez niego karta lekko faluje.
  const aim = new THREE.Vector2(), cur = new THREE.Vector2();
  let hover = false;
  const host = o.canvas.parentElement!;
  const move = (e: PointerEvent) => {
    const b = host.getBoundingClientRect();
    aim.set(((e.clientX - b.left) / b.width - 0.5) * 2, ((e.clientY - b.top) / b.height - 0.5) * 2).clampScalar(-1, 1);
    hover = true;
  };
  const leave = () => { hover = false; };
  host.addEventListener('pointermove', move); host.addEventListener('pointerleave', leave); host.addEventListener('pointerup', leave);

  const spins = o.rare ? 2 : 1, FLIP = o.rare ? 1300 : 950;
  let t0 = -1, raf = 0, flipped = false, ready = false;
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop);
    if (t0 < 0) t0 = now + o.delay;
    const t = now - t0, p = Math.min(1, Math.max(0, t / FLIP));
    // obrót z rewersu (PI) na awers (0), złota karta kręci się dodatkowo; w połowie stuk
    card.rotation.y = Math.PI * (2 * spins - 1) * (1 - easeOutBack(p));
    const lift = Math.sin(Math.PI * easeInOut(p));
    card.position.z = lift * o.w * 0.35;
    if (p >= 0.5 && !flipped) { flipped = true; o.onFlip(); }
    const idle = p >= 1 ? (now - t0 - FLIP) / 1000 : 0;
    if (!hover) aim.set(Math.sin(idle * 1.1) * 0.35, Math.cos(idle * 0.8) * 0.2).multiplyScalar(Math.min(1, idle));
    cur.lerp(aim, 0.08);
    card.rotation.y += cur.x * 0.35; card.rotation.x = cur.y * 0.3 + lift * 0.15;
    fu.tilt.value.set(cur.x, -cur.y); fu.time.value = now / 1000;
    fu.flash.value = o.rare ? Math.max(0, 1 - Math.abs(p - 0.62) * 7) * 0.7 : 0;
    if (N) {
      const s = Math.max(0, (t - FLIP * 0.55) / 900);
      sparkM.opacity = s > 0 && s < 1 ? 1 - s : 0;
      for (let i = 0; i < N; i++) pos.set([dir[i].x * s * o.w * 0.9, dir[i].y * s * o.h * 0.8, 20 + dir[i].z * o.w * s], i * 3);
      sparkG.attributes.position.needsUpdate = true;
    }
    r.render(scene, cam);
    if (!ready) { ready = true; o.onReady(); }
  };
  raf = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(raf);
    host.removeEventListener('pointermove', move); host.removeEventListener('pointerleave', leave); host.removeEventListener('pointerup', leave);
    scene.traverse((x) => { if (x instanceof THREE.Mesh || x instanceof THREE.Points) { x.geometry.dispose(); [x.material].flat().forEach((m) => m.dispose()); } });
    fu.map.value.dispose(); bu.map.value.dispose();
    r.dispose(); r.forceContextLoss();
  };
}
