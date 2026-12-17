/**
 * 3D model cards (Sketchfab-style) for the product sections.
 * Each .model-card[data-model] loads its GLB only when it comes near the viewport.
 * three.js is vendored under /product/vendor/three (r187), mapped by the import map in index.html.
 *
 * Interaction: the model turns on its own; drag to orbit. Wheel zoom only after a click,
 * so the page keeps scrolling normally. On touch, the card is activated with a tap.
 */
const cards = [...document.querySelectorAll('.model-card[data-model]')];
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

let threeP = null;
const loadThree = () =>
  (threeP ||= Promise.all([
    import('three'),
    import('three/addons/controls/OrbitControls.js'),
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/environments/RoomEnvironment.js'),
  ]));

const near = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      near.unobserve(e.target);
      initCard(e.target);
    }
  },
  { rootMargin: '600px 0px' },
);
cards.forEach((c) => near.observe(c));

async function initCard(card) {
  const stage = card.querySelector('.mc-stage');
  const bar = card.querySelector('.mc-load i');
  const setProgress = (p) => bar && (bar.style.transform = `scaleX(${p})`);

  let THREE, OrbitControls, GLTFLoader, RoomEnvironment;
  try {
    const [t, oc, gl, re] = await loadThree();
    THREE = t;
    OrbitControls = oc.OrbitControls;
    GLTFLoader = gl.GLTFLoader;
    RoomEnvironment = re.RoomEnvironment;
  } catch {
    return fail(card);
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return fail(card);
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = 'mc-canvas';
  stage.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  // Opaque studio backdrop: with a transparent canvas, three fills the glass refraction with white
  scene.background = new THREE.Color(getComputedStyle(card).getPropertyValue('--mc-bg').trim() || '#ecece8');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.9;
  // Studio with softboxes, only for glass and lacquer: crisp vertical highlights like the renders
  const studio = pmrem.fromScene(studioScene(THREE), 0.01).texture;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(28, 1, 0.001, 100);

  // Key light with a soft contact shadow; fill comes from the environment
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.normalBias = 0.02;
  scene.add(key, key.target);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShadowMaterial({ opacity: 0.16 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Load the model
  let gltf;
  try {
    gltf = await new GLTFLoader().loadAsync(card.dataset.model, (xhr) => {
      if (xhr.total) setProgress(xhr.loaded / xhr.total);
    });
  } catch {
    return fail(card);
  }
  const model = gltf.scene;
  const glassNames = (card.dataset.glass || '').split(',').map((s) => s.trim()).filter(Boolean);

  // Optional print texture for a material the GLB exports untextured (data-label + data-label-mat)
  let label = null;
  if (card.dataset.label) {
    try {
      label = await new THREE.TextureLoader().loadAsync(card.dataset.label);
      label.colorSpace = THREE.SRGBColorSpace;
      label.flipY = false;
      label.anisotropy = renderer.capabilities.getMaxAnisotropy();
    } catch {
      label = null;
    }
  }

  let meshes = 0;
  model.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    o.castShadow = true;
    o.receiveShadow = true;
    const m = o.material;
    if (glassNames.includes(m.name)) {
      // The GLB carries the glass as an opaque white: make it a real transmissive glass
      const tint = m.color.clone();
      o.material = new THREE.MeshPhysicalMaterial({
        name: m.name,
        color: 0xffffff,
        metalness: 0,
        roughness: 0.015,
        transmission: 1,
        thickness: Number(card.dataset.thickness || 0.004),
        ior: 1.5,
        attenuationColor: tint,
        attenuationDistance: Number(card.dataset.attenuation || 0.5),
        specularIntensity: 1,
        envMap: studio,
        envMapIntensity: 1.25,
        side: THREE.FrontSide,
      });
      o.castShadow = false;
      m.dispose();
    } else if (m.name === card.dataset.paintMat) {
      // Lacquer: brand pink under a glossy clear coat
      o.material = new THREE.MeshPhysicalMaterial({
        name: m.name,
        color: new THREE.Color(card.dataset.paint || m.color),
        metalness: 0,
        roughness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.03,
        envMap: studio,
        envMapIntensity: 1.1,
      });
      m.dispose();
    } else if (label && m.name === card.dataset.labelMat) {
      // Stretch the print over this mesh's own UV island
      const uv = o.geometry.attributes.uv;
      let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity;
      for (let i = 0; i < uv.count; i++) {
        const u = uv.getX(i), v = uv.getY(i);
        u0 = Math.min(u0, u); u1 = Math.max(u1, u);
        v0 = Math.min(v0, v); v1 = Math.max(v1, v);
      }
      const flipU = card.dataset.labelFlip === 'u' || card.dataset.labelFlip === 'uv';
      const flipV = card.dataset.labelFlip === 'v' || card.dataset.labelFlip === 'uv';
      label.repeat.set((flipU ? -1 : 1) / (u1 - u0), (flipV ? -1 : 1) / (v1 - v0));
      label.offset.set(flipU ? u1 / (u1 - u0) : -u0 / (u1 - u0), flipV ? v1 / (v1 - v0) : -v0 / (v1 - v0));
      m.map = label;
      m.color.set(0xffffff);
      m.transparent = true;
      m.depthWrite = false;
      m.polygonOffset = true;
      m.polygonOffsetFactor = -2;
      m.needsUpdate = true;
      o.castShadow = false;
      o.renderOrder = 2;
    } else if (m.map) {
      m.map.anisotropy = renderer.capabilities.getMaxAnisotropy();
    }
  });

  // Centre on x/z, stand on y = 0
  const box = new THREE.Box3().setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= box.min.y;
  scene.add(model);
  box.setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const r = sphere.radius;

  ground.scale.setScalar(r * 8);
  key.position.set(r * 2.2, r * 4, r * 2.6);
  key.target.position.set(0, 0, 0);
  const sc = key.shadow.camera;
  sc.left = sc.bottom = -r * 1.6;
  sc.right = sc.top = r * 1.6;
  sc.near = r * 0.5;
  sc.far = r * 10;
  sc.updateProjectionMatrix();

  // Camera framing: fit the bounding sphere, three-quarter view, slightly above
  const target = new THREE.Vector3(0, size.y * 0.45, 0);
  // Fit by the real silhouette (turning cylinder of radius rx, height size.y), not the bounding sphere
  // Real turning radius: farthest vertex from the vertical axis (the box diagonal overstates it)
  let rx = 0;
  {
    const v = new THREE.Vector3();
    model.updateMatrixWorld(true);
    model.traverse((o) => {
      if (!o.isMesh) return;
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld);
        rx = Math.max(rx, Math.hypot(v.x, v.z));
      }
    });
  }
  const vHalf = THREE.MathUtils.degToRad(camera.fov / 2);
  const fitFor = (aspect) => {
    const hHalf = Math.atan(Math.tan(vHalf) * aspect);
    return Math.max(size.y * 0.62 / Math.tan(vHalf), rx * 1.12 / Math.tan(hHalf)) + rx;
  };
  const dist = fitFor(16 / 9);
  const home = new THREE.Vector3().setFromSphericalCoords(
    dist,
    THREE.MathUtils.degToRad(72),
    THREE.MathUtils.degToRad(Number(card.dataset.azimuth || 28)),
  ).add(target);
  camera.near = dist / 100;
  camera.far = dist * 20;
  camera.position.copy(home);
  camera.updateProjectionMatrix();

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minDistance = dist * 0.45;
  controls.maxDistance = dist * 1.8;
  controls.maxPolarAngle = THREE.MathUtils.degToRad(92);
  controls.autoRotate = !reduce;
  controls.autoRotateSpeed = 1.4;
  controls.update();

  // Touch: the page scrolls through the card until it is tapped
  const touch = matchMedia('(pointer: coarse)').matches;
  const setActive = (on) => {
    card.classList.toggle('is-active', on);
    controls.enableZoom = on;
    if (touch) {
      controls.enabled = on;
      renderer.domElement.style.touchAction = on ? 'none' : 'pan-y';
    }
  };
  setActive(false);
  renderer.domElement.addEventListener('pointerdown', () => {
    if (!card.classList.contains('is-active')) setActive(true);
    stopAuto();
  });
  card.addEventListener('pointerleave', (e) => {
    if (e.pointerType === 'mouse' && !document.fullscreenElement) setActive(false);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!card.contains(e.target)) setActive(false);
  });

  // Toolbar
  const btnRotate = card.querySelector('[data-act="rotate"]');
  const syncRotate = () => btnRotate?.setAttribute('aria-pressed', String(controls.autoRotate));
  const stopAuto = () => {
    controls.autoRotate = false;
    syncRotate();
  };
  syncRotate();
  btnRotate?.addEventListener('click', () => {
    controls.autoRotate = !controls.autoRotate;
    syncRotate();
  });

  let fly = null;
  card.querySelector('[data-act="reset"]')?.addEventListener('click', () => {
    fly = { from: camera.position.clone(), t0: performance.now() };
  });

  const btnFull = card.querySelector('[data-act="full"]');
  if (!card.requestFullscreen) btnFull?.remove();
  btnFull?.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else card.requestFullscreen().then(() => setActive(true)).catch(() => {});
  });

  // Size follows the stage
  const resize = () => {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // Portrait screens: fit the model to the narrower horizontal field of view too
    const fit = fitFor(camera.aspect);
    const dir = home.clone().sub(target).setLength(fit);
    const zoomed = Math.abs(camera.position.distanceTo(target) - home.distanceTo(target)) > 1e-6;
    home.copy(target).add(dir);
    controls.maxDistance = fit * 1.8;
    camera.far = fit * 20;
    camera.updateProjectionMatrix();
    if (!zoomed) camera.position.sub(target).setLength(fit).add(target);
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  // Render only while the card is on screen
  const ease = (t) => 1 - Math.pow(1 - t, 3);
  const tick = () => {
    if (fly) {
      const t = Math.min((performance.now() - fly.t0) / 700, 1);
      camera.position.lerpVectors(fly.from, home, ease(t));
      if (t === 1) fly = null;
    }
    controls.update();
    renderer.render(scene, camera);
  };
  new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? tick : null), {
    threshold: 0,
  }).observe(card);

  const meta = card.querySelector('.mc-meta');
  if (meta) {
    const tris = countTris(model);
    meta.textContent = `${meshes} parts · ${fmt(tris)} triangles`;
  }
  card.classList.add('is-ready');
}

function studioScene(THREE) {
  const scene = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.BoxGeometry(12, 8, 12),
    new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(0.12), side: THREE.BackSide }),
  );
  room.position.y = 2;
  scene.add(room);
  const box = (w, h, x, y, z, k) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setScalar(k), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, y * 0.4, 0);
    scene.add(m);
  };
  box(1.1, 5, -3.6, 1.5, 2.2, 10); // key strip, front left
  box(0.6, 5, 3.4, 1.5, 2.6, 7); // fill strip, front right
  box(0.35, 5, 1.2, 1.5, -4.5, 5); // rim strip, back
  box(0.35, 5, -1.6, 1.5, -4.5, 3); // second rim, back
  box(5, 3, 0, 5.5, 0, 2.2); // soft top
  return scene;
}

function countTris(root) {
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry;
    n += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  return n;
}

function fmt(n) {
  return n >= 1000 ? `${(n / 1000).toFixed(n >= 100000 ? 0 : 1)}k` : String(n);
}

function fail(card) {
  card.classList.add('is-failed');
  const msg = card.querySelector('.mc-hint');
  if (msg) msg.textContent = '3D preview is not available on this device';
}
