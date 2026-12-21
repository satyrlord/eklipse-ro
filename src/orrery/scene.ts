import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  LineLoop,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Texture,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { OrreryRelease } from "../release-catalog.ts";
import {
  CAMERA_FOV_DEG,
  DISK_INNER_RADIUS,
  DISK_LIGHT_RADIUS,
  DISK_OUTER_RADIUS,
  DRAG_CLICK_THRESHOLD_PX,
  HOVERED_PLATE_SCALE,
  LENSING_RADIUS,
  SCHWARZSCHILD_RADIUS,
  SELECTED_PLATE_SCALE,
  SHADOW_RADIUS,
  computeFocusDistance,
  computeOverviewDistance,
  computeViewOffset,
  easeInOutCubic,
  hexToRgbUnit,
  orbitAngularSpeed,
  plateWorldSize,
  radiusOfYear,
  seededRandom,
  yearValue,
  type RectBounds,
} from "./layout.ts";
import {
  BLACK_HOLE_FRAGMENT_SHADER,
  BLACK_HOLE_PLACEHOLDER_FRAGMENT_SHADER,
  BLACK_HOLE_VERTEX_SHADER,
  PLATE_FRAGMENT_SHADER,
  PLATE_VERTEX_SHADER,
} from "./shaders.ts";

// Duration of the crossfade from the stand-in shadow to the ray-traced black hole.
const BLACK_HOLE_FADE_MS = 600;

export interface OrrerySceneOptions {
  canvas: HTMLCanvasElement;
  labelLayer: HTMLElement;
  panelElement: HTMLElement;
  releases: readonly OrreryRelease[];
  initialSelected: string;
  initialFocus: string | null;
  getFreeRect: () => RectBounds;
  isMobile: () => boolean;
  reducedMotionQuery: MediaQueryList;
  onSelect: (slug: string) => void;
  onUnfocus: () => void;
  onContextLost: () => void;
}

export interface OrrerySceneApi {
  setSelected: (slug: string) => void;
  /** Shows the hover state of one plate without a camera flight. Use null to clear it. */
  preview: (slug: string | null) => void;
  focus: (slug: string) => void;
  unfocus: () => void;
  relayout: () => void;
  dispose: () => void;
}

interface PlateBody {
  release: OrreryRelease;
  mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  mat: ShaderMaterial;
  texture: Texture;
  orbit: LineLoop<BufferGeometry, LineBasicMaterial | LineDashedMaterial>;
  radius: number;
  archive: boolean;
  size: number;
  aspect: number;
  angle: number;
  omega: number;
  paused: boolean;
  scale: number;
  pos: Vector3;
}

interface TetherCurve {
  a: PlateBody;
  b: PlateBody;
  line: Line<BufferGeometry, LineBasicMaterial>;
  attr: BufferAttribute;
  mat: LineBasicMaterial;
}

interface Pose {
  pos: Vector3;
  target: Vector3;
  mode: "overview" | "focus";
}

interface ActiveFlight {
  p0: Vector3;
  t0: Vector3;
  p1: Vector3;
  t1: Vector3;
  start: number;
  dur: number;
  mode: "overview" | "focus";
  lift: number;
}

const ORRERY_COLORS = {
  void: "#080706",
  core: "#000000",
  diskHot: "#fff2dc",
  gold: "#e6b85e",
  ember: "#ff6748",
  emberDeep: "#a93225",
  bone: "#ead9b8",
  boneBright: "#f8ead0",
} as const;

function rgbColorVector(hex: string): Vector3 {
  const [r, g, b] = hexToRgbUnit(hex);
  return new Vector3(r, g, b);
}

// The black-hole shader adds light in linear space and encodes its output back to sRGB.
function linearColorVector(hex: string): Vector3 {
  const [r, g, b] = hexToRgbUnit(hex);
  return new Vector3(r ** 2.2, g ** 2.2, b ** 2.2);
}

function buildPlateLabel(element: HTMLElement, release: OrreryRelease): void {
  element.replaceChildren();
  const year = document.createElement("b");
  year.textContent = String(release.year);
  element.append(year, release.mainTitle);
}

export function createOrreryScene(options: OrrerySceneOptions): OrrerySceneApi {
  const {
    canvas,
    labelLayer,
    panelElement,
    releases,
    initialSelected,
    initialFocus,
    getFreeRect,
    isMobile,
    reducedMotionQuery,
    onSelect,
    onUnfocus,
    onContextLost,
  } = options;

  const palette = {
    ember: rgbColorVector(ORRERY_COLORS.ember),
    bone: rgbColorVector(ORRERY_COLORS.bone),
    bright: rgbColorVector(ORRERY_COLORS.boneBright),
  };

  const rand = seededRandom(20010001);
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(ORRERY_COLORS.void, 1);

  const scene = new Scene();
  const camera = new PerspectiveCamera(CAMERA_FOV_DEG, window.innerWidth / window.innerHeight, 0.1, 1200);
  const controls = new OrbitControls(camera, canvas);
  canvas.style.removeProperty("cursor");
  controls.enableDamping = !reducedMotionQuery.matches;
  controls.dampingFactor = 0.07;
  controls.enablePan = false;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.7;
  controls.minPolarAngle = 0.12;
  controls.maxPolarAngle = 1.42;

  const releaseBySlug = new Map(releases.map((release) => [release.slug, release]));
  const geometriesToDispose: BufferGeometry[] = [];
  const materialsToDispose: Array<{ dispose: () => void }> = [];
  const texturesToDispose: Texture[] = [];

  // Star field
  {
    const count = 1800;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const sinTheta = Math.sqrt(1 - u * u);
      const radius = 260 + rand() * 260;
      positions[i * 3] = sinTheta * Math.cos(theta) * radius;
      positions[i * 3 + 1] = u * radius;
      positions[i * 3 + 2] = sinTheta * Math.sin(theta) * radius;
    }
    const starGeometry = new BufferGeometry();
    starGeometry.setAttribute("position", new BufferAttribute(positions, 3));
    const starMaterial = new PointsMaterial({
      color: ORRERY_COLORS.bone,
      size: 1.3,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    geometriesToDispose.push(starGeometry);
    materialsToDispose.push(starMaterial);
    const stars = new Points(starGeometry, starMaterial);
    // Draw stars first so the opaque inner disk can hide the stars behind it.
    stars.renderOrder = -1;
    scene.add(stars);
  }

  // Black hole. The opaque shadow sphere writes depth, so orbit lines behind the shadow stay hidden.
  // The lensing sphere runs the ray tracer. It draws the disk, its lensed images, and the photon ring.
  {
    const coreGeo = new SphereGeometry(SHADOW_RADIUS, 64, 32);
    const coreMat = new MeshBasicMaterial({ color: ORRERY_COLORS.core });
    geometriesToDispose.push(coreGeo);
    materialsToDispose.push(coreMat);
    scene.add(new Mesh(coreGeo, coreMat));
  }

  const blackHoleMat = new ShaderMaterial({
    name: "black-hole",
    uniforms: {
      uTime: { value: 0 },
      uRs: { value: SCHWARZSCHILD_RADIUS },
      uDiskIn: { value: DISK_INNER_RADIUS / SCHWARZSCHILD_RADIUS },
      uDiskOut: { value: DISK_OUTER_RADIUS / SCHWARZSCHILD_RADIUS },
      uLightRadius: { value: DISK_LIGHT_RADIUS / SCHWARZSCHILD_RADIUS },
      uBound: { value: LENSING_RADIUS / SCHWARZSCHILD_RADIUS },
      uExposure: { value: 1.4 },
      uOmega: { value: 1.1 },
      uMaxSteps: { value: 128 },
      uEdgeRays: { value: 5 },
      uCrossings: { value: 2 },
      uOctaves: { value: 5 },
      uOpacity: { value: 0 },
      uHot: { value: linearColorVector(ORRERY_COLORS.diskHot) },
      uGold: { value: linearColorVector(ORRERY_COLORS.gold) },
      uEmber: { value: linearColorVector(ORRERY_COLORS.ember) },
      uDeep: { value: linearColorVector(ORRERY_COLORS.emberDeep) },
    },
    vertexShader: BLACK_HOLE_VERTEX_SHADER,
    fragmentShader: BLACK_HOLE_FRAGMENT_SHADER,
    // Premultiplied output adds disk light and lets opaque gas cover the stars and far plates behind it.
    transparent: true,
    premultipliedAlpha: true,
    blending: NormalBlending,
    // Back faces give one fragment for each covered pixel, also when the camera is inside the sphere.
    side: BackSide,
    // The shadow sphere is nearer than these back faces. Depth testing would hide the disk in front of the shadow.
    depthTest: false,
    depthWrite: false,
  });
  // The ray-tracer shader takes a long time to compile on some GPUs. A small stand-in shader shows the
  // dark shadow first. The ray tracer compiles in the background and then fades in over the stand-in.
  const placeholderMat = new ShaderMaterial({
    uniforms: {
      uRs: blackHoleMat.uniforms.uRs!,
      uLightRadius: blackHoleMat.uniforms.uLightRadius!,
      uOpacity: { value: 1 },
      uGold: blackHoleMat.uniforms.uGold!,
      uEmber: blackHoleMat.uniforms.uEmber!,
    },
    vertexShader: BLACK_HOLE_VERTEX_SHADER,
    fragmentShader: BLACK_HOLE_PLACEHOLDER_FRAGMENT_SHADER,
    transparent: true,
    premultipliedAlpha: true,
    blending: NormalBlending,
    side: BackSide,
    depthTest: false,
    depthWrite: false,
  });
  const lensGeo = new SphereGeometry(LENSING_RADIUS, 64, 32);
  geometriesToDispose.push(lensGeo);
  materialsToDispose.push(blackHoleMat, placeholderMat);
  // Create the stand-in before the ray-tracer mesh so its lower object id draws first during the crossfade.
  const placeholderMesh = new Mesh(lensGeo, placeholderMat);
  scene.add(placeholderMesh);
  const blackHoleMesh = new Mesh(lensGeo, blackHoleMat);
  let blackHoleState: "placeholder" | "fading" | "live" = "placeholder";
  let blackHoleRevealStart = 0;
  let blackHoleCompileTimer = 0;
  let disposed = false;
  canvas.dataset.blackHole = blackHoleState;

  labelLayer.replaceChildren();

  let demandRafId = 0;
  let rafId = 0;
  let renderCount = 0;
  let lastRenderSync = 0;
  let lastTime = performance.now();
  let isRendering = false;
  let simTime = 0;

  let selectedSlug = initialSelected;
  let focusedSlug: string | null = initialFocus;
  let hoveredSlug: string | null = null;
  // The catalog index sets this slug on pointer hover or keyboard focus of one link.
  let previewSlug: string | null = null;
  let flight: ActiveFlight | null = null;

  const scheduleDemandRender = () => {
    if (disposed || !reducedMotionQuery.matches || demandRafId || document.hidden) {
      return;
    }
    demandRafId = window.requestAnimationFrame((now) => {
      demandRafId = 0;
      if (!disposed) {
        renderFrame(now, false);
      }
    });
  };

  // Cover plates and orbits (prioritize initial selected texture first)
  const textureLoader = new TextureLoader();
  const textureBySlug = new Map<string, Texture>();
  const prioritizedReleases = [...releases].sort((a, b) =>
    a.slug === initialSelected ? -1 : b.slug === initialSelected ? 1 : 0,
  );
  for (const release of prioritizedReleases) {
    const texture = textureLoader.load(`/assets/covers/orbit/${release.cover}`, () => {
      scheduleDemandRender();
    });
    texture.anisotropy = 4;
    texturesToDispose.push(texture);
    textureBySlug.set(release.slug, texture);
  }

  const plateGeo = new PlaneGeometry(1, 1);
  geometriesToDispose.push(plateGeo);

  const mobile = isMobile();
  const bodies: PlateBody[] = releases.map((release) => {
    const texture = textureBySlug.get(release.slug)!;

    const archive = release.kind === "archive";
    const mat = new ShaderMaterial({
      uniforms: {
        uMap: { value: texture },
        uSat: { value: archive ? 0.1 : 1 },
        uDim: { value: 1 },
        uAlpha: { value: 1 },
        uEdge: { value: palette.bone.clone() },
        uEdgeA: { value: 0.5 },
        uLift: { value: 0 },
      },
      vertexShader: PLATE_VERTEX_SHADER,
      fragmentShader: PLATE_FRAGMENT_SHADER,
      // Transparent so non-focused plates can fade out of the focused cover's sightline
      transparent: true,
    });
    materialsToDispose.push(mat);

    const mesh = new Mesh(plateGeo, mat);
    mesh.userData.slug = release.slug;
    scene.add(mesh);

    const radius = radiusOfYear(yearValue(release));
    const orbitPts: Vector3[] = [];
    for (let i = 0; i < 256; i += 1) {
      const a = (i / 256) * Math.PI * 2;
      orbitPts.push(new Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
    }
    const orbitGeo = new BufferGeometry().setFromPoints(orbitPts);
    const orbitMat = archive
      ? new LineDashedMaterial({
          color: ORRERY_COLORS.bone,
          dashSize: 0.45,
          gapSize: 0.4,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
      : new LineBasicMaterial({
          color: ORRERY_COLORS.bone,
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
        });
    geometriesToDispose.push(orbitGeo);
    materialsToDispose.push(orbitMat);

    const orbit = new LineLoop(orbitGeo, orbitMat);
    if (archive) {
      orbit.computeLineDistances();
    }
    scene.add(orbit);

    const angle = MathUtils.degToRad(release.startAngle);
    const initialPos = new Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
    mesh.position.copy(initialPos);

    return {
      release,
      mesh,
      mat,
      texture,
      orbit,
      radius,
      archive,
      size: plateWorldSize(archive, mobile),
      aspect: release.coverHeight / release.coverWidth,
      angle,
      omega: orbitAngularSpeed(radius),
      paused: release.slug === initialFocus,
      scale: release.slug === initialSelected ? SELECTED_PLATE_SCALE : 1,
      pos: initialPos,
    };
  });

  const bodyBySlug = new Map(bodies.map((body) => [body.release.slug, body]));

  // Tethers between paired originals and remasters
  const TETHER_SEGMENTS = 48;
  const tethers: TetherCurve[] = [];
  for (const body of bodies) {
    if (body.archive || !body.release.pairOf) {
      continue;
    }
    const pairedBody = bodyBySlug.get(body.release.pairOf)!;
    const tetherGeo = new BufferGeometry();
    const attr = new BufferAttribute(new Float32Array(TETHER_SEGMENTS * 3), 3);
    tetherGeo.setAttribute("position", attr);
    const tetherMat = new LineBasicMaterial({
      color: ORRERY_COLORS.ember,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    geometriesToDispose.push(tetherGeo);
    materialsToDispose.push(tetherMat);
    const line = new Line(tetherGeo, tetherMat);
    line.frustumCulled = false;
    scene.add(line);
    tethers.push({ a: body, b: pairedBody, line, attr, mat: tetherMat });
  }

  const tmpA = new Vector3();
  const tmpB = new Vector3();
  const tmpC = new Vector3();

  function updateTether(tether: TetherCurve): void {
    tmpA.copy(tether.a.pos).sub(camera.position).normalize().multiplyScalar(tether.a.size * tether.a.scale * 0.6).add(tether.a.pos);
    tmpB.copy(tether.b.pos).sub(camera.position).normalize().multiplyScalar(tether.b.size * tether.b.scale * 0.6).add(tether.b.pos);
    tmpC.copy(tmpA).add(tmpB).multiplyScalar(0.5 * 0.55);
    tmpC.y = tmpA.distanceTo(tmpB) * 0.2 + 1.2;
    const array = tether.attr.array as Float32Array;
    for (let i = 0; i < TETHER_SEGMENTS; i += 1) {
      const s = i / (TETHER_SEGMENTS - 1);
      const u = 1 - s;
      array[i * 3] = u * u * tmpA.x + 2 * u * s * tmpC.x + s * s * tmpB.x;
      array[i * 3 + 1] = u * u * tmpA.y + 2 * u * s * tmpC.y + s * s * tmpB.y;
      array[i * 3 + 2] = u * u * tmpA.z + 2 * u * s * tmpC.z + s * s * tmpB.z;
    }
    tether.attr.needsUpdate = true;
  }

  // Hover label: the only on-canvas text, naming a cover before the visitor commits to it
  const hovLabel = document.createElement("span");
  hovLabel.className = "plabel";
  labelLayer.append(hovLabel);

  const offset = { x: 0, y: 0, tx: 0, ty: 0 };
  let free: RectBounds = { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight };
  let canvasRect = { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

  function updateBodySizes(): void {
    const currentlyMobile = isMobile();
    for (const body of bodies) {
      body.size = plateWorldSize(body.archive, currentlyMobile);
    }
  }

  function layout(snap = false): void {
    const W = window.innerWidth;
    const H = window.innerHeight;
    renderer.setSize(W, H, false);
    canvasRect = canvas.getBoundingClientRect();
    camera.aspect = W / H;
    free = getFreeRect();
    const targetOffset = computeViewOffset(W, H, free);
    offset.tx = targetOffset.x;
    offset.ty = targetOffset.y;
    if (snap || reducedMotionQuery.matches) {
      offset.x = offset.tx;
      offset.y = offset.ty;
    }
    camera.setViewOffset(W, H, offset.x, offset.y, W, H);
    camera.updateProjectionMatrix();
  }

  function overviewPose(azimuth?: number): Pose {
    const currentFree = getFreeRect();
    const { distance, polar } = computeOverviewDistance(window.innerHeight, currentFree, isMobile());
    return {
      pos: new Vector3().setFromSphericalCoords(distance, polar, azimuth ?? controls.getAzimuthalAngle()),
      target: new Vector3(),
      mode: "overview",
    };
  }

  function focusPose(body: PlateBody): Pose {
    const position = body.pos.clone();
    const normal = position.clone().setY(0).normalize();
    const tangent = new Vector3(-normal.z, 0, normal.x);
    const currentlyMobile = isMobile();
    const direction = normal
      .clone()
      .multiplyScalar(0.8)
      .addScaledVector(tangent, -0.46)
      .add(new Vector3(0, currentlyMobile ? 0.75 : 0.42, 0))
      .normalize();
    const distance = computeFocusDistance(body.size * body.aspect, window.innerHeight, getFreeRect(), currentlyMobile);
    return {
      pos: position.clone().addScaledVector(direction, distance),
      target: position,
      mode: "focus",
    };
  }

  function applyLimits(mode: "overview" | "focus"): void {
    if (mode === "focus") {
      controls.minDistance = 2.5;
      controls.maxDistance = 40;
    } else {
      controls.minDistance = 8;
      controls.maxDistance = 140;
    }
  }

  function flyTo(pose: Pose, durationMs: number): void {
    hoveredSlug = null;
    const alreadyAtPose =
      camera.position.distanceTo(pose.pos) < 0.01 && controls.target.distanceTo(pose.target) < 0.01;
    if (reducedMotionQuery.matches || alreadyAtPose) {
      flight = null;
      camera.position.copy(pose.pos);
      controls.target.copy(pose.target);
      applyLimits(pose.mode);
      controls.enabled = true;
      controls.update();
      camera.updateMatrixWorld();
      for (const body of bodies) {
        body.mesh.quaternion.copy(camera.quaternion);
        body.mesh.updateMatrixWorld();
      }
      scheduleDemandRender();
      return;
    }
    flight = {
      p0: camera.position.clone(),
      t0: controls.target.clone(),
      p1: pose.pos,
      t1: pose.target,
      start: performance.now(),
      dur: durationMs,
      mode: pose.mode,
      lift: camera.position.distanceTo(pose.pos) * 0.16,
    };
    controls.enabled = false;
  }

  // Pointer picking
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  const meshes = bodies.map((body) => body.mesh);
  let pointerIn = false;
  let downPoint: { x: number; y: number } | null = null;

  const setPointerFromEvent = (event: PointerEvent) => {
    pointer.set(
      ((event.clientX - canvasRect.left) / Math.max(1, canvasRect.width)) * 2 - 1,
      -((event.clientY - canvasRect.top) / Math.max(1, canvasRect.height)) * 2 + 1,
    );
  };

  function hitTest(): string | null {
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(meshes, false);
    // Faded plates in front of the focused cover must not steal its clicks
    if (focusedSlug && hits.some((hit) => hit.object.userData.slug === focusedSlug)) {
      return focusedSlug;
    }
    const hit = hits[0];
    return hit ? (hit.object.userData.slug as string) : null;
  }

  const handlePointerMove = (event: PointerEvent) => {
    setPointerFromEvent(event);
    pointerIn = true;
    if (reducedMotionQuery.matches && !flight && !downPoint) {
      const nextHovered = hitTest();
      if (nextHovered !== hoveredSlug) {
        hoveredSlug = nextHovered;
        scheduleDemandRender();
      }
    }
  };

  const handlePointerLeave = () => {
    pointerIn = false;
    if (hoveredSlug !== null) {
      hoveredSlug = null;
      scheduleDemandRender();
    }
  };

  const clearDragState = () => {
    downPoint = null;
    canvas.classList.remove("is-dragging");
  };

  const cancelFlight = () => {
    if (!flight) {
      return;
    }
    flight = null;
    applyLimits(focusedSlug ? "focus" : "overview");
    controls.enabled = true;
  };

  const handlePointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }
    cancelFlight();
    hoveredSlug = null;
    downPoint = { x: event.clientX, y: event.clientY };
    canvas.classList.add("is-dragging");
    canvas.classList.remove("is-hovering");
    scheduleDemandRender();
  };

  const handleWheel = () => {
    cancelFlight();
  };

  const handlePointerUp = (event: PointerEvent) => {
    const startPoint = downPoint;
    clearDragState();
    if (!startPoint) {
      return;
    }
    const moved = Math.hypot(event.clientX - startPoint.x, event.clientY - startPoint.y);
    if (moved > DRAG_CLICK_THRESHOLD_PX || event.target !== canvas) {
      return;
    }
    setPointerFromEvent(event);
    const hitSlug = hitTest();
    if (hitSlug) {
      onSelect(hitSlug);
    } else if (focusedSlug) {
      onUnfocus();
    }
  };

  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerleave", handlePointerLeave);
  canvas.addEventListener("pointerdown", handlePointerDown, { capture: true });
  canvas.addEventListener("pointercancel", clearDragState);
  canvas.addEventListener("lostpointercapture", clearDragState);
  canvas.addEventListener("wheel", handleWheel, { capture: true, passive: true });
  window.addEventListener("pointerup", handlePointerUp);
  window.addEventListener("blur", clearDragState);

  const handleControlsChange = () => {
    if (reducedMotionQuery.matches && !isRendering) {
      scheduleDemandRender();
    }
  };
  controls.addEventListener("change", handleControlsChange);

  const camUp = new Vector3();
  const projected = new Vector3();
  const labelState = new WeakMap<HTMLElement, { visible: boolean; transform: string }>();

  function hideLabel(element: HTMLElement): void {
    const cached = labelState.get(element);
    if (cached && !cached.visible) {
      return;
    }
    element.style.visibility = "hidden";
    labelState.set(element, { visible: false, transform: cached?.transform ?? "" });
  }

  function placeLabel(element: HTMLElement, world: Vector3, show: boolean): void {
    projected.copy(world).project(camera);
    const x = Math.round(((projected.x + 1) / 2) * window.innerWidth * 2) / 2;
    const y = Math.round(((1 - projected.y) / 2) * window.innerHeight * 2) / 2;
    if (!show || projected.z > 1 || projected.z < -1) {
      hideLabel(element);
      return;
    }
    const transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
    const cached = labelState.get(element);
    if (cached && cached.visible && cached.transform === transform) {
      return;
    }
    if (!cached?.visible) {
      element.style.visibility = "visible";
    }
    element.style.transform = transform;
    labelState.set(element, { visible: true, transform });
  }

  function renderFrame(now: number, advanceMotion: boolean): void {
    isRendering = true;
    const dt = advanceMotion ? Math.min(0.05, Math.max(0, (now - lastTime) / 1000)) : 0;
    lastTime = now;
    if (advanceMotion) {
      simTime += dt;
    }

    if (Math.abs(offset.tx - offset.x) > 0.5 || Math.abs(offset.ty - offset.y) > 0.5) {
      const k = advanceMotion ? 0.12 : 1;
      offset.x += (offset.tx - offset.x) * k;
      offset.y += (offset.ty - offset.y) * k;
      camera.setViewOffset(window.innerWidth, window.innerHeight, offset.x, offset.y, window.innerWidth, window.innerHeight);
      camera.updateProjectionMatrix();
    }

    if (flight) {
      if (!advanceMotion) {
        camera.position.copy(flight.p1);
        controls.target.copy(flight.t1);
        applyLimits(flight.mode);
        flight = null;
        controls.enabled = true;
        controls.update();
      } else {
        const k = Math.min(1, (now - flight.start) / flight.dur);
        const eased = easeInOutCubic(k);
        camera.position.lerpVectors(flight.p0, flight.p1, eased);
        camera.position.y += Math.sin(Math.PI * eased) * flight.lift;
        controls.target.lerpVectors(flight.t0, flight.t1, eased);
        camera.lookAt(controls.target);
        if (k >= 1) {
          applyLimits(flight.mode);
          flight = null;
          controls.enabled = true;
          controls.update();
        }
      }
    } else {
      controls.update();
    }

    camera.updateMatrixWorld();
    camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);

    blackHoleMat.uniforms.uTime!.value = simTime;
    if (blackHoleState === "fading") {
      const k = reducedMotionQuery.matches ? 1 : Math.min(1, Math.max(0, (now - blackHoleRevealStart) / BLACK_HOLE_FADE_MS));
      blackHoleMat.uniforms.uOpacity!.value = k;
      placeholderMat.uniforms.uOpacity!.value = 1 - k;
      if (k >= 1) {
        scene.remove(placeholderMesh);
        blackHoleState = "live";
      }
      if (canvas.dataset.blackHole !== blackHoleState) {
        canvas.dataset.blackHole = blackHoleState;
      }
    }

    for (const body of bodies) {
      if (advanceMotion && !body.paused) {
        body.angle += body.omega * dt;
      }
      body.pos.set(Math.cos(body.angle) * body.radius, 0, Math.sin(body.angle) * body.radius);
      body.mesh.position.copy(body.pos);
      body.mesh.quaternion.copy(camera.quaternion);
    }

    if (pointerIn && !flight && !downPoint) {
      hoveredSlug = hitTest();
    } else {
      hoveredSlug = null;
    }
    canvas.classList.toggle("is-hovering", Boolean(hoveredSlug));
    if (!hoveredSlug && !focusedSlug && previewSlug) {
      hoveredSlug = previewSlug;
    }

    const pairOfSelected = releaseBySlug.get(selectedSlug)?.pairOf;
    const lerp = advanceMotion ? 0.14 : 1;

    for (const body of bodies) {
      const slug = body.release.slug;
      const isSelected = slug === selectedSlug;
      const isHovered = slug === hoveredSlug;
      const isFocused = slug === focusedSlug;
      const isPair = slug === pairOfSelected;
      const uniforms = body.mat.uniforms;
      const targetSat = body.archive && !isSelected && !isHovered ? 0.1 : 1;
      const targetDim = focusedSlug && !isSelected && !isPair ? 0.4 : 1;
      const targetAlpha = focusedSlug && !isFocused ? (isPair ? 0.5 : 0.14) : 1;
      const targetScale = isSelected ? SELECTED_PLATE_SCALE : isHovered ? HOVERED_PLATE_SCALE : 1;

      (uniforms.uSat!.value as number) += (targetSat - (uniforms.uSat!.value as number)) * lerp;
      (uniforms.uDim!.value as number) += (targetDim - (uniforms.uDim!.value as number)) * lerp;
      (uniforms.uAlpha!.value as number) += (targetAlpha - (uniforms.uAlpha!.value as number)) * lerp;
      // Draw the focused cover last and on top so no neighbor occludes it.
      body.mat.depthWrite = (uniforms.uAlpha!.value as number) > 0.98;
      body.mat.depthTest = !isFocused;
      body.mesh.renderOrder = isFocused ? 10 : 0;
      body.scale += (targetScale - body.scale) * lerp;
      (uniforms.uEdge!.value as Vector3).copy(isSelected ? palette.ember : isHovered ? palette.bright : palette.bone);
      uniforms.uEdgeA!.value = isSelected || isHovered ? 1 : 0.5;
      uniforms.uLift!.value = body.size * body.scale * 0.6;
      body.mesh.scale.set(body.size * body.scale, body.size * body.aspect * body.scale, 1);

      const orbitMat = body.orbit.material;
      orbitMat.color.set(isSelected ? ORRERY_COLORS.ember : ORRERY_COLORS.bone);
      orbitMat.opacity = isSelected
        ? 0.58
        : slug === pairOfSelected
          ? 0.36
          : focusedSlug
            ? 0.08
            : body.archive
              ? 0.22
              : 0.16;
    }

    for (const tether of tethers) {
      updateTether(tether);
      const active = tether.a.release.slug === selectedSlug || tether.b.release.slug === selectedSlug;
      tether.mat.opacity = active ? 0.95 : 0.32;
    }

    const hoveredBody = hoveredSlug && hoveredSlug !== focusedSlug ? bodyBySlug.get(hoveredSlug) : undefined;
    if (hoveredBody) {
      if (hovLabel.dataset.slug !== hoveredBody.release.slug) {
        buildPlateLabel(hovLabel, hoveredBody.release);
        hovLabel.dataset.slug = hoveredBody.release.slug;
      }
      placeLabel(
        hovLabel,
        tmpB.copy(hoveredBody.pos).addScaledVector(camUp, (hoveredBody.size * hoveredBody.aspect * hoveredBody.scale) / 2 + 0.28),
        true,
      );
    } else {
      hideLabel(hovLabel);
    }

    renderer.render(scene, camera);
    renderCount += 1;
    if (!advanceMotion || now - lastRenderSync >= 80) {
      lastRenderSync = now;
      canvas.dataset.renders = String(renderCount);
    }
    isRendering = false;
  }

  function tick(now: number): void {
    if (reducedMotionQuery.matches) {
      rafId = 0;
      syncLoopState();
      return;
    }
    if (document.hidden) {
      rafId = 0;
      return;
    }
    rafId = window.requestAnimationFrame(tick);
    renderFrame(now, true);
  }

  function cancelRafLoop(): void {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function cancelDemandLoop(): void {
    if (demandRafId) {
      window.cancelAnimationFrame(demandRafId);
      demandRafId = 0;
    }
  }

  function syncLoopState(): void {
    const reduced = reducedMotionQuery.matches;
    controls.enableDamping = !reduced;
    if (reduced) {
      cancelRafLoop();
      canvas.dataset.loop = "idle";
      scheduleDemandRender();
      return;
    }
    cancelDemandLoop();
    canvas.dataset.loop = "running";
    if (!document.hidden && !rafId) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }
  }

  const handleVisibilityChange = () => {
    if (document.hidden) {
      cancelRafLoop();
      cancelDemandLoop();
    } else {
      syncLoopState();
    }
  };

  let wasMobile = isMobile();
  let lastFreeWidth = 0;
  let lastFreeHeight = 0;
  const handleRelayout = () => {
    updateBodySizes();
    layout();
    const nowMobile = isMobile();
    const freeWidth = free.right - free.left;
    const freeHeight = free.bottom - free.top;
    const sizeChanged = Math.abs(freeWidth - lastFreeWidth) > 12 || Math.abs(freeHeight - lastFreeHeight) > 12;
    if ((nowMobile !== wasMobile || sizeChanged) && !downPoint) {
      const crossedBreakpoint = nowMobile !== wasMobile;
      wasMobile = nowMobile;
      lastFreeWidth = freeWidth;
      lastFreeHeight = freeHeight;
      const focusedBody = focusedSlug ? bodyBySlug.get(focusedSlug) : undefined;
      flyTo(focusedBody ? focusPose(focusedBody) : overviewPose(), crossedBreakpoint ? 600 : 360);
    }
    scheduleDemandRender();
  };

  const handleReducedMotionChange = () => {
    syncLoopState();
  };

  const handleContextLost = (event: Event) => {
    event.preventDefault();
    onContextLost();
  };

  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("resize", handleRelayout);
  reducedMotionQuery.addEventListener("change", handleReducedMotionChange);
  canvas.addEventListener("webglcontextlost", handleContextLost);

  const panelObserver = new ResizeObserver(() => {
    layout();
    scheduleDemandRender();
  });
  panelObserver.observe(panelElement);

  // Initial pose
  layout(true);
  lastFreeWidth = free.right - free.left;
  lastFreeHeight = free.bottom - free.top;
  const focusedInitialBody = initialFocus ? bodyBySlug.get(initialFocus) : undefined;
  const initialPose = focusedInitialBody ? focusPose(focusedInitialBody) : overviewPose(-0.2);

  if (reducedMotionQuery.matches) {
    flyTo(initialPose, 1500);
  } else if (focusedInitialBody) {
    const home = overviewPose(-0.2);
    camera.position.copy(home.pos);
    controls.target.copy(home.target);
    flyTo(initialPose, 1200);
  } else {
    camera.position.copy(initialPose.pos).multiplyScalar(1.45).setY(initialPose.pos.y * 2.0);
    controls.target.set(0, 0, 0);
    flyTo(initialPose, 2400);
  }

  // Compile the ray tracer after the first frame, so the plates and the stand-in show first.
  // compileAsync polls the GPU compile status, so the page stays responsive while the shader compiles.
  function compileBlackHole(): void {
    blackHoleCompileTimer = 0;
    if (disposed || renderer.getContext().isContextLost()) {
      return;
    }
    const staging = new Scene();
    staging.add(blackHoleMesh);
    try {
      void renderer
        .compileAsync(staging, camera, scene)
        .then(() => {
          const gl = renderer.getContext();
          if (disposed || gl.isContextLost()) {
            return;
          }
          const compiled = renderer.info.programs?.find((entry) => entry.name === blackHoleMat.name);
          if (!compiled?.program || !gl.getProgramParameter(compiled.program as WebGLProgram, gl.LINK_STATUS)) {
            return;
          }
          scene.add(blackHoleMesh);
          blackHoleRevealStart = performance.now();
          blackHoleState = "fading";
          scheduleDemandRender();
        })
        .catch(() => {
          // Keep the stand-in shadow if background shader compilation fails.
        });
    } catch {
      // Keep the stand-in shadow if background shader compilation throws.
    }
  }

  renderFrame(performance.now(), false);
  syncLoopState();
  blackHoleCompileTimer = window.setTimeout(compileBlackHole, 0);

  return {
    setSelected(slug: string) {
      selectedSlug = slug;
      scheduleDemandRender();
    },
    preview(slug: string | null) {
      if (slug === previewSlug) {
        return;
      }
      previewSlug = slug;
      scheduleDemandRender();
    },
    focus(slug: string) {
      for (const body of bodies) {
        body.paused = body.release.slug === slug;
      }
      focusedSlug = slug;
      layout();
      lastFreeWidth = free.right - free.left;
      lastFreeHeight = free.bottom - free.top;
      flyTo(focusPose(bodyBySlug.get(slug)!), 1500);
      scheduleDemandRender();
    },
    unfocus() {
      for (const body of bodies) {
        body.paused = false;
      }
      focusedSlug = null;
      layout();
      lastFreeWidth = free.right - free.left;
      lastFreeHeight = free.bottom - free.top;
      flyTo(overviewPose(), 1500);
      scheduleDemandRender();
    },
    relayout() {
      handleRelayout();
    },
    dispose() {
      disposed = true;
      window.clearTimeout(blackHoleCompileTimer);
      cancelRafLoop();
      cancelDemandLoop();
      panelObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("resize", handleRelayout);
      reducedMotionQuery.removeEventListener("change", handleReducedMotionChange);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      canvas.removeEventListener("pointerdown", handlePointerDown, { capture: true });
      canvas.removeEventListener("pointercancel", clearDragState);
      canvas.removeEventListener("lostpointercapture", clearDragState);
      canvas.removeEventListener("wheel", handleWheel, { capture: true });
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("blur", clearDragState);
      controls.removeEventListener("change", handleControlsChange);
      controls.dispose();
      canvas.style.removeProperty("cursor");
      for (const geometry of geometriesToDispose) {
        geometry.dispose();
      }
      for (const material of materialsToDispose) {
        material.dispose();
      }
      for (const texture of texturesToDispose) {
        texture.dispose();
      }
      renderer.dispose();
      labelLayer.replaceChildren();
      delete canvas.dataset.loop;
      delete canvas.dataset.renders;
      delete canvas.dataset.blackHole;
    },
  };
}
