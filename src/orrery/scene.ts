import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Line,
  LineBasicMaterial,
  LineDashedMaterial,
  LineLoop,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  Raycaster,
  RingGeometry,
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
  AXIS_ANGLE_DEG,
  CAMERA_FOV_DEG,
  DRAG_CLICK_THRESHOLD_PX,
  YEAR_BOTTOM,
  YEAR_BREAK_HIGH,
  YEAR_BREAK_LOW,
  YEAR_TOP,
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
  DISK_FRAGMENT_SHADER,
  DISK_VERTEX_SHADER,
  GLOW_FRAGMENT_SHADER,
  GLOW_VERTEX_SHADER,
  PLATE_FRAGMENT_SHADER,
  PLATE_VERTEX_SHADER,
} from "./shaders.ts";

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
  onContextLost: () => void;
}

export interface OrrerySceneApi {
  setSelected: (slug: string) => void;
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

function rgbColorVector(hex: string): Vector3 {
  const [r, g, b] = hexToRgbUnit(hex);
  return new Vector3(r, g, b);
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
    onContextLost,
  } = options;

  const palette = {
    hot: rgbColorVector("#fff2dc"),
    gold: rgbColorVector("#e6b85e"),
    ember: rgbColorVector("#ff6748"),
    deep: rgbColorVector("#a93225"),
    bone: rgbColorVector("#ead9b8"),
    bright: rgbColorVector("#f8ead0"),
  };

  const rand = seededRandom(20010001);
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setClearColor(0x080706, 1);

  const scene = new Scene();
  const camera = new PerspectiveCamera(CAMERA_FOV_DEG, window.innerWidth / window.innerHeight, 0.1, 1200);
  const controls = new OrbitControls(camera, canvas);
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
      color: 0xead9b8,
      size: 1.3,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    geometriesToDispose.push(starGeometry);
    materialsToDispose.push(starMaterial);
    scene.add(new Points(starGeometry, starMaterial));
  }

  // Black hole: event core, accretion disk, photon ring
  {
    const coreGeo = new SphereGeometry(1, 64, 32);
    const coreMat = new MeshBasicMaterial({ color: 0x000000 });
    geometriesToDispose.push(coreGeo);
    materialsToDispose.push(coreMat);
    scene.add(new Mesh(coreGeo, coreMat));
  }

  const diskMat = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uInner: { value: 1.45 },
      uOuter: { value: 3.7 },
      uHot: { value: palette.hot },
      uGold: { value: palette.gold },
      uEmber: { value: palette.ember },
      uDeep: { value: palette.deep },
    },
    vertexShader: DISK_VERTEX_SHADER,
    fragmentShader: DISK_FRAGMENT_SHADER,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
    side: DoubleSide,
  });
  {
    const diskGeo = new RingGeometry(1.45, 3.7, 256, 6).rotateX(-Math.PI / 2);
    geometriesToDispose.push(diskGeo);
    materialsToDispose.push(diskMat);
    scene.add(new Mesh(diskGeo, diskMat));
  }

  const glowMat = new ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uTilt: { value: 1 },
      uHot: { value: palette.hot },
      uGold: { value: palette.gold },
      uEmber: { value: palette.ember },
    },
    vertexShader: GLOW_VERTEX_SHADER,
    fragmentShader: GLOW_FRAGMENT_SHADER,
    transparent: true,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const glowGeo = new PlaneGeometry(10, 10);
  geometriesToDispose.push(glowGeo);
  materialsToDispose.push(glowMat);
  const glow = new Mesh(glowGeo, glowMat);
  scene.add(glow);

  // Broken radial year axis (2026-2020 // 2012-2006)
  labelLayer.replaceChildren();
  const yearLabels: Array<{ el: HTMLSpanElement; pos: Vector3 }> = [];
  {
    const axisAngle = MathUtils.degToRad(AXIS_ANGLE_DEG);
    const axisDir = new Vector3(Math.cos(axisAngle), 0, Math.sin(axisAngle));
    const axisPerp = new Vector3(-Math.sin(axisAngle), 0, Math.cos(axisAngle));
    const axisPoints: Vector3[] = [
      axisDir.clone().multiplyScalar(radiusOfYear(YEAR_TOP)),
      axisDir.clone().multiplyScalar(radiusOfYear(YEAR_BREAK_HIGH)),
      axisDir.clone().multiplyScalar(radiusOfYear(YEAR_BREAK_LOW)),
      axisDir.clone().multiplyScalar(radiusOfYear(YEAR_BOTTOM)),
    ];

    const addYearTick = (y: number, labelSide: number) => {
      const point = axisDir.clone().multiplyScalar(radiusOfYear(y));
      const len = y % 2 === 0 ? 0.34 : 0.16;
      axisPoints.push(point.clone().addScaledVector(axisPerp, -len), point.clone().addScaledVector(axisPerp, len));
      if (y % 2 === 0 && y < YEAR_TOP) {
        const label = document.createElement("span");
        label.className = "ylabel";
        label.textContent = String(y);
        labelLayer.append(label);
        yearLabels.push({ el: label, pos: point.clone().addScaledVector(axisPerp, 0.95 * labelSide) });
      }
    };

    for (let y = YEAR_BREAK_HIGH; y <= YEAR_TOP; y += 1) {
      addYearTick(y, y % 4 === 0 ? -1 : 1);
    }
    for (let y = YEAR_BOTTOM; y <= YEAR_BREAK_LOW; y += 1) {
      addYearTick(y, y % 4 === 0 ? -1 : 1);
    }

    // Parallel diagonal break slashes across the empty 2019-2012 gap
    const breakCenterRadius = (radiusOfYear(YEAR_BREAK_HIGH) + radiusOfYear(YEAR_BREAK_LOW)) / 2;
    const slashHalfLength = 0.34;
    const slashSkew = 0.2;
    for (const r of [breakCenterRadius - 0.19, breakCenterRadius + 0.19]) {
      const center = axisDir.clone().multiplyScalar(r);
      axisPoints.push(
        center.clone().addScaledVector(axisPerp, -slashHalfLength).addScaledVector(axisDir, -slashSkew),
        center.clone().addScaledVector(axisPerp, slashHalfLength).addScaledVector(axisDir, slashSkew),
      );
    }
    const breakLabel = document.createElement("span");
    breakLabel.className = "ylabel ylabel--break";
    breakLabel.textContent = "2019–2012";
    labelLayer.append(breakLabel);
    yearLabels.push({
      el: breakLabel,
      pos: axisDir.clone().multiplyScalar(breakCenterRadius).addScaledVector(axisPerp, 1.75),
    });

    const axisGeometry = new BufferGeometry().setFromPoints(axisPoints);
    const axisMaterial = new LineBasicMaterial({
      color: 0xead9b8,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    geometriesToDispose.push(axisGeometry);
    materialsToDispose.push(axisMaterial);
    scene.add(new LineSegments(axisGeometry, axisMaterial));
  }

  let demandRafId = 0;
  let rafId = 0;
  let renderCount = 0;
  let lastTime = performance.now();
  let isRendering = false;
  let simTime = 0;

  let selectedSlug = initialSelected;
  let focusedSlug: string | null = initialFocus;
  let hoveredSlug: string | null = null;
  let flight: ActiveFlight | null = null;

  const scheduleDemandRender = () => {
    if (!reducedMotionQuery.matches || demandRafId || document.hidden) {
      return;
    }
    demandRafId = window.requestAnimationFrame((now) => {
      demandRafId = 0;
      renderFrame(now, false);
    });
  };

  // Cover plates and orbits
  const textureLoader = new TextureLoader();
  const plateGeo = new PlaneGeometry(1, 1);
  geometriesToDispose.push(plateGeo);

  const mobile = isMobile();
  const bodies: PlateBody[] = releases.map((release) => {
    const texture = textureLoader.load(`/assets/covers/orbit/${release.cover}`, () => {
      scheduleDemandRender();
    });
    texture.anisotropy = 4;
    texturesToDispose.push(texture);

    const archive = release.kind === "archive";
    const mat = new ShaderMaterial({
      uniforms: {
        uMap: { value: texture },
        uSat: { value: archive ? 0.1 : 1 },
        uDim: { value: 1 },
        uEdge: { value: palette.bone.clone() },
        uEdgeA: { value: 0.5 },
        uLift: { value: 0 },
      },
      vertexShader: PLATE_VERTEX_SHADER,
      fragmentShader: PLATE_FRAGMENT_SHADER,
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
          color: 0xead9b8,
          dashSize: 0.45,
          gapSize: 0.4,
          transparent: true,
          opacity: 0.22,
          depthWrite: false,
        })
      : new LineBasicMaterial({
          color: 0xead9b8,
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
      size: plateWorldSize(radius, mobile),
      aspect: release.coverHeight / release.coverWidth,
      angle,
      omega: orbitAngularSpeed(radius),
      paused: release.slug === initialFocus,
      scale: release.slug === initialSelected ? 1.14 : 1,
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
      color: 0xff6748,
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

  // Plate DOM labels
  const selLabel = document.createElement("span");
  selLabel.className = "plabel is-selected";
  const hovLabel = document.createElement("span");
  hovLabel.className = "plabel";
  labelLayer.append(selLabel, hovLabel);

  const offset = { x: 0, y: 0, tx: 0, ty: 0 };
  let free: RectBounds = { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight };

  function updateBodySizes(): void {
    const currentlyMobile = isMobile();
    for (const body of bodies) {
      body.size = plateWorldSize(body.radius, currentlyMobile);
    }
  }

  function layout(snap = false): void {
    const W = window.innerWidth;
    const H = window.innerHeight;
    renderer.setSize(W, H, false);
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
    if (reducedMotionQuery.matches) {
      flight = null;
      camera.position.copy(pose.pos);
      controls.target.copy(pose.target);
      applyLimits(pose.mode);
      controls.enabled = true;
      controls.update();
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
    const rect = canvas.getBoundingClientRect();
    pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
  };

  function hitTest(): string | null {
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(meshes, false)[0];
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

  const handlePointerDown = (event: PointerEvent) => {
    downPoint = { x: event.clientX, y: event.clientY };
    canvas.classList.add("is-dragging");
  };

  const handlePointerUp = (event: PointerEvent) => {
    canvas.classList.remove("is-dragging");
    if (!downPoint) {
      return;
    }
    const moved = Math.hypot(event.clientX - downPoint.x, event.clientY - downPoint.y);
    downPoint = null;
    if (moved > DRAG_CLICK_THRESHOLD_PX || event.target !== canvas) {
      return;
    }
    setPointerFromEvent(event);
    const hitSlug = hitTest();
    if (hitSlug) {
      onSelect(hitSlug);
    }
  };

  canvas.addEventListener("pointermove", handlePointerMove);
  canvas.addEventListener("pointerleave", handlePointerLeave);
  canvas.addEventListener("pointerdown", handlePointerDown);
  window.addEventListener("pointerup", handlePointerUp);

  const handleControlsChange = () => {
    if (reducedMotionQuery.matches && !isRendering) {
      scheduleDemandRender();
    }
  };
  controls.addEventListener("change", handleControlsChange);

  const camUp = new Vector3();
  const projected = new Vector3();

  function placeLabel(element: HTMLElement, world: Vector3, show: boolean, clipToFree: boolean): void {
    projected.copy(world).project(camera);
    const x = ((projected.x + 1) / 2) * window.innerWidth;
    const y = ((1 - projected.y) / 2) * window.innerHeight;
    const outside =
      clipToFree && (x < free.left + 12 || x > free.right - 12 || y < free.top + 12 || y > free.bottom - 12);
    if (!show || outside || projected.z > 1 || projected.z < -1) {
      element.style.visibility = "hidden";
      return;
    }
    element.style.visibility = "visible";
    element.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -100%)`;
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

    diskMat.uniforms.uTime!.value = simTime;
    glowMat.uniforms.uTime!.value = simTime;
    glow.quaternion.copy(camera.quaternion);
    glowMat.uniforms.uTilt!.value = 1 - Math.abs(tmpC.copy(camera.position).normalize().y) * 0.75;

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
    }
    canvas.classList.toggle("is-hovering", Boolean(hoveredSlug));

    const pairOfSelected = releaseBySlug.get(selectedSlug)?.pairOf;
    const lerp = advanceMotion ? 0.14 : 1;

    for (const body of bodies) {
      const slug = body.release.slug;
      const isSelected = slug === selectedSlug;
      const isHovered = slug === hoveredSlug;
      const uniforms = body.mat.uniforms;
      const targetSat = body.archive && !isSelected && !isHovered ? 0.1 : 1;
      const targetDim = focusedSlug && !isSelected && slug !== pairOfSelected ? 0.5 : 1;
      const targetScale = isSelected ? 1.14 : isHovered ? 1.07 : 1;

      (uniforms.uSat!.value as number) += (targetSat - (uniforms.uSat!.value as number)) * lerp;
      (uniforms.uDim!.value as number) += (targetDim - (uniforms.uDim!.value as number)) * lerp;
      body.scale += (targetScale - body.scale) * lerp;
      (uniforms.uEdge!.value as Vector3).copy(isSelected ? palette.ember : isHovered ? palette.bright : palette.bone);
      uniforms.uEdgeA!.value = isSelected || isHovered ? 1 : 0.5;
      uniforms.uLift!.value = body.size * body.scale * 0.6;
      body.mesh.scale.set(body.size * body.scale, body.size * body.aspect * body.scale, 1);

      const orbitMat = body.orbit.material;
      orbitMat.color.setHex(isSelected ? 0xff6748 : 0xead9b8);
      orbitMat.opacity = isSelected ? 0.58 : slug === pairOfSelected ? 0.36 : body.archive ? 0.22 : 0.16;
    }

    for (const tether of tethers) {
      updateTether(tether);
      const active = tether.a.release.slug === selectedSlug || tether.b.release.slug === selectedSlug;
      tether.mat.opacity = active ? 0.95 : 0.32;
    }

    const selectedBody = bodyBySlug.get(selectedSlug)!;
    placeLabel(
      selLabel,
      tmpA.copy(selectedBody.pos).addScaledVector(camUp, (selectedBody.size * selectedBody.aspect * selectedBody.scale) / 2 + 0.28),
      focusedSlug !== selectedSlug,
      false,
    );

    const hoveredBody = hoveredSlug && hoveredSlug !== selectedSlug ? bodyBySlug.get(hoveredSlug) : undefined;
    if (hoveredBody) {
      if (hovLabel.dataset.slug !== hoveredBody.release.slug) {
        buildPlateLabel(hovLabel, hoveredBody.release);
        hovLabel.dataset.slug = hoveredBody.release.slug;
      }
      placeLabel(
        hovLabel,
        tmpB.copy(hoveredBody.pos).addScaledVector(camUp, (hoveredBody.size * hoveredBody.aspect * hoveredBody.scale) / 2 + 0.28),
        true,
        false,
      );
    } else {
      hovLabel.style.visibility = "hidden";
    }

    for (const item of yearLabels) {
      placeLabel(item.el, item.pos, !focusedSlug, true);
    }

    renderer.render(scene, camera);
    renderCount += 1;
    canvas.dataset.renders = String(renderCount);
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
  const handleRelayout = () => {
    updateBodySizes();
    layout();
    const nowMobile = isMobile();
    if (nowMobile !== wasMobile) {
      wasMobile = nowMobile;
      const focusedBody = focusedSlug ? bodyBySlug.get(focusedSlug) : undefined;
      flyTo(focusedBody ? focusPose(focusedBody) : overviewPose(), 600);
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
  const initialBody = bodyBySlug.get(selectedSlug)!;
  buildPlateLabel(selLabel, initialBody.release);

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

  renderFrame(performance.now(), false);
  syncLoopState();

  return {
    setSelected(slug: string) {
      selectedSlug = slug;
      buildPlateLabel(selLabel, bodyBySlug.get(slug)!.release);
      scheduleDemandRender();
    },
    focus(slug: string) {
      for (const body of bodies) {
        body.paused = body.release.slug === slug;
      }
      focusedSlug = slug;
      flyTo(focusPose(bodyBySlug.get(slug)!), 1500);
      scheduleDemandRender();
    },
    unfocus() {
      for (const body of bodies) {
        body.paused = false;
      }
      focusedSlug = null;
      flyTo(overviewPose(), 1500);
      scheduleDemandRender();
    },
    relayout() {
      handleRelayout();
    },
    dispose() {
      cancelRafLoop();
      cancelDemandLoop();
      panelObserver.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("resize", handleRelayout);
      reducedMotionQuery.removeEventListener("change", handleReducedMotionChange);
      canvas.removeEventListener("webglcontextlost", handleContextLost);
      canvas.removeEventListener("pointermove", handlePointerMove);
      canvas.removeEventListener("pointerleave", handlePointerLeave);
      canvas.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      controls.removeEventListener("change", handleControlsChange);
      controls.dispose();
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
    },
  };
}
