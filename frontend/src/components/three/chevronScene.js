// Brushed-metal KLARVES chevrons in three.js. Loaded on demand (dynamic import) so the 3D library
// never ships with the main app bundle. Two variants:
//   hero  sign-in artwork: two large "<" chevrons on deep teal, arms running off the frame
//   mark  small header logo: the same chevrons, brighter, on a transparent background
import {
  ACESFilmicToneMapping, AmbientLight, Color, DirectionalLight, ExtrudeGeometry, Group, Mesh,
  MeshPhysicalMaterial, PMREMGenerator, PerspectiveCamera, PointLight, SRGBColorSpace, Scene, Shape,
  Vector2, WebGLRenderer,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const SQ = Math.SQRT1_2;

/** A "<" chevron band: arm length L, band width W, rounded bend r. Apex at the origin, opening right. */
export const chevronShape = (L = 4, W = 0.9, r = 0.35) => {
  const d = W / SQ;                    // horizontal offset between outer and inner edge at 45 degrees
  const along = (x, y, t) => [x + t * SQ, y + t * SQ];
  const alongDown = (x, y, t) => [x + t * SQ, y - t * SQ];
  const s = new Shape();
  // start on the lower outer arm, go round the outer bend, up the top arm, back down the inner edge
  const [bx, by] = alongDown(0, 0, r);
  s.moveTo(...alongDown(0, 0, L));
  s.lineTo(bx, by);
  s.quadraticCurveTo(0, 0, ...along(0, 0, r));
  s.lineTo(...along(0, 0, L));
  s.lineTo(...along(d, 0, L));
  const ri = r * 0.55;
  s.lineTo(...along(d, 0, ri));
  s.quadraticCurveTo(d, 0, ...alongDown(d, 0, ri));
  s.lineTo(...alongDown(d, 0, L));
  s.closePath();
  return s;
};

const PALETTE = {
  hero: { color: '#0a8582', sheen: '#3fd6cc', background: null },
  mark: { color: '#06b6b2', sheen: '#7af0ea', background: null },
};

export function createChevronScene(canvas, { variant = 'hero', animate = true } = {}) {
  const hero = variant === 'hero';
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, hero ? 1.75 : 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = hero ? 0.92 : 1.2;

  const scene = new Scene();
  const pmrem = new PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;

  const camera = new PerspectiveCamera(hero ? 32 : 30, 1, 0.1, 100);
  camera.position.set(0, 0, hero ? 13 : 9.5);

  const p = PALETTE[variant];
  const material = new MeshPhysicalMaterial({
    color: new Color(p.color), metalness: 1, roughness: hero ? 0.36 : 0.3,
    clearcoat: hero ? 0.35 : 0.6, clearcoatRoughness: 0.25,
    anisotropy: 0.9, anisotropyRotation: Math.PI / 4,   // brushed-metal streaks along the arms
    sheen: hero ? 0.12 : 0.3, sheenColor: new Color(p.sheen), envMapIntensity: hero ? 0.75 : 1.3,
  });

  const L = hero ? 7 : 2.6;
  const W = hero ? 1.15 : 0.95;
  const geometry = new ExtrudeGeometry(chevronShape(L, W, hero ? 0.55 : 0.32), {
    depth: hero ? 0.45 : 0.32, bevelEnabled: true, bevelThickness: hero ? 0.12 : 0.08,
    bevelSize: hero ? 0.1 : 0.07, bevelSegments: 6, curveSegments: 24,
  });
  geometry.center();

  const group = new Group();
  const gap = hero ? 2.65 : 1.45;
  for (let i = 0; i < 2; i += 1) {
    const m = new Mesh(geometry, material);
    m.position.x = i * gap - gap / 2;
    m.position.z = i * -0.08;
    group.add(m);
  }
  // Hero: arms run off the top-right and bottom-right like the artwork
  if (hero) group.position.set(2.05, 0, 0);
  scene.add(group);

  scene.add(new AmbientLight('#0d4d4e', hero ? 0.9 : 1.4));
  const key = new DirectionalLight('#d9fffb', hero ? 2.1 : 2.2);
  key.position.set(-4, 5, 6);
  scene.add(key);
  const rim = new DirectionalLight('#2fd9cf', hero ? 1.6 : 1.2);
  rim.position.set(5, -3, -2);
  scene.add(rim);
  const sweep = new PointLight('#b8fff8', hero ? 40 : 18, 30, 2);
  sweep.position.set(0, 0, 5);
  scene.add(sweep);

  // ---------------------------------------------------------------- sizing
  const resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  // ---------------------------------------------------------------- motion
  const pointer = new Vector2(0, 0);
  const target = new Vector2(0, 0);
  const onPointer = (e) => {
    const rect = canvas.getBoundingClientRect();
    target.set(((e.clientX - rect.left) / rect.width) * 2 - 1, ((e.clientY - rect.top) / rect.height) * 2 - 1);
  };
  window.addEventListener('pointermove', onPointer, { passive: true });

  let raf = 0;
  let visible = true;
  let start = performance.now();
  const render = (now) => {
    const t = (now - start) / 1000;
    pointer.lerp(target, 0.05);
    const sway = animate ? Math.sin(t * 0.35) : 0;
    group.rotation.y = (hero ? -0.32 : -0.25) + sway * 0.12 + pointer.x * 0.18;
    group.rotation.x = (hero ? 0.06 : 0.1) + pointer.y * 0.1;
    group.position.y = animate ? Math.sin(t * 0.6) * (hero ? 0.12 : 0.05) : 0;
    // the highlight slides along the brushed surface
    sweep.position.x = animate ? Math.sin(t * 0.5) * (hero ? 6 : 3) : 2;
    sweep.position.y = animate ? Math.cos(t * 0.4) * (hero ? 4 : 2) : 1;
    renderer.render(scene, camera);
  };
  const loop = (now) => {
    render(now);
    if (animate && visible) raf = requestAnimationFrame(loop);
  };
  const io = new IntersectionObserver(([entry]) => {
    const was = visible;
    visible = entry.isIntersecting && document.visibilityState === 'visible';
    if (visible && !was && animate) { start = performance.now() - 1; raf = requestAnimationFrame(loop); }
  });
  io.observe(canvas);
  const onVis = () => {
    visible = document.visibilityState === 'visible';
    if (visible && animate) raf = requestAnimationFrame(loop);
  };
  document.addEventListener('visibilitychange', onVis);
  raf = requestAnimationFrame(loop);

  return {
    dispose() {
      cancelAnimationFrame(raf);
      io.disconnect();
      ro.disconnect();
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVis);
      geometry.dispose();
      material.dispose();
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
