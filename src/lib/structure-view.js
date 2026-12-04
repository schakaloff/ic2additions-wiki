/* A rotatable model of a multiblock made of full cubes, drawn with three.js. The picture is only redrawn when
 * something changes. Faces are shaded the way Minecraft shades blocks. */
import { WebGLRenderer, Scene, PerspectiveCamera, BoxGeometry, Mesh, MeshBasicMaterial, TextureLoader, NearestFilter,
  SRGBColorSpace, EdgesGeometry, LineSegments, LineBasicMaterial, Raycaster, Vector2, Color } from 'three';
import { tr } from './i18n.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const SHADE = [0.6, 0.6, 1, 0.5, 0.8, 0.8];        // east, west, up, down, south, north: the order of a box's faces

/* layers[y][z] is a row of letters along x (`s` is empty); z = 0 is the front, where the hatch faces (north, towards -z) */
export function structureView(host, { layers, legend, name, picked }) {
  const size = { x: layers[0][0].length, y: layers.length, z: layers[0].length };
  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', tr('3D model, {x} wide, {y} tall, {z} deep', size));
  host.append(canvas);
  const tip = document.createElement('div'); tip.className = 'stage-tip'; tip.hidden = true; host.append(tip);

  const scene = new Scene(), camera = new PerspectiveCamera(40, 1, 0.1, 100);
  const draw = () => renderer.render(scene, camera);
  const loader = new TextureLoader(), textures = new Map();
  const texture = (path) => {
    if (!textures.has(path)) {
      const t = loader.load(path, draw);
      t.magFilter = NearestFilter; t.colorSpace = SRGBColorSpace;
      textures.set(path, t);
    }
    return textures.get(path);
  };
  const materials = Object.fromEntries(Object.entries(legend).map(([c, b]) =>
    [c, b.faces.map((path, i) => new MeshBasicMaterial({ map: texture(path), color: new Color().setScalar(SHADE[i]), alphaTest: 0.1 }))]));

  const cube = new BoxGeometry(1, 1, 1), edges = new EdgesGeometry(cube);
  const outline = new LineBasicMaterial({ color: 0x06182f, transparent: true, opacity: 0.55 });
  const ghost = new LineBasicMaterial({ color: 0x7fb0e6, transparent: true, opacity: 0.22 });
  const newest = new LineBasicMaterial({ color: 0xffb347, depthTest: false });   // drawn over its neighbours
  const blocks = [];
  layers.forEach((rows, y) => rows.forEach((row, z) => [...row].forEach((letter, x) => {
    if (letter === 's') return;                      // a spot the game does not check: nothing there
    const mesh = new Mesh(cube, materials[letter]);
    mesh.position.set(x - (size.x - 1) / 2, y - (size.y - 1) / 2, z - (size.z - 1) / 2);
    const lines = new LineSegments(edges, outline); lines.position.copy(mesh.position);
    scene.add(mesh, lines);
    blocks.push({ mesh, lines, letter, y });
  })));

  /* start in front of the hatch, a little to one side and above */
  const distance = Math.max(size.x, size.y, size.z) * 2.1;
  camera.position.set(distance * 0.62, distance * 0.5, -distance * 0.72);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false; controls.minDistance = distance * 0.55; controls.maxDistance = distance * 2;
  controls.addEventListener('change', draw);

  function resize() {
    const w = host.clientWidth, h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w < h * 1.2 ? 52 : 40;             // a narrow screen needs a wider view to fit the long side
    camera.updateProjectionMatrix(); controls.update(); draw();
  }
  new ResizeObserver(resize).observe(host);

  const ray = new Raycaster(), pointer = new Vector2();
  const blockAt = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(blocks.filter((b) => b.mesh.visible).map((b) => b.mesh), false)[0];
    return hit ? blocks.find((b) => b.mesh === hit.object) : null;
  };
  let pressedAt = null;
  canvas.addEventListener('pointerdown', (e) => { pressedAt = [e.clientX, e.clientY]; tip.hidden = true; });
  canvas.addEventListener('pointerup', (e) => {       // a press that did not drag is a click
    if (pressedAt && Math.hypot(e.clientX - pressedAt[0], e.clientY - pressedAt[1]) < 6) { const b = blockAt(e); if (b) picked(b.letter); }
    pressedAt = null;
  });
  canvas.addEventListener('pointermove', (e) => {
    const b = e.pointerType === 'mouse' && !pressedAt ? blockAt(e) : null;
    tip.hidden = !b; if (b) tip.textContent = name(b.letter);
  });
  canvas.addEventListener('pointerleave', () => { tip.hidden = true; });

  /* which blocks are solid; the rest stay as faint outlines. `last` is outlined in amber */
  function show(solid, last = null) {
    blocks.forEach((b, i) => {
      const on = solid(b, i);
      b.mesh.visible = on;
      b.lines.material = i === last ? newest : on ? outline : ghost;
      b.lines.renderOrder = i === last ? 1 : 0;
    });
    tip.hidden = true; draw();
  }

  resize();
  return {
    /* the letters in the order they are built: bottom layer first, each from the front row back */
    order: blocks.map((b) => ({ letter: b.letter, y: b.y })),
    /* the first `n` blocks of that order, the latest one marked while the build is unfinished */
    showPlaced(n) { show((b, i) => i < n, n > 0 && n < blocks.length ? n - 1 : null); },
    /* only layer `y` is solid, the others stay as faint outlines; null shows everything */
    showLayer(y) { show((b) => y == null || b.y === y); },
  };
}
