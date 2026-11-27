export const BLACK_HOLE_VERTEX_SHADER = `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

// Ray-trace a non-rotating (Schwarzschild) black hole with a thin accretion disk.
// Lengths in this shader use the Schwarzschild radius as the unit.
// Each pixel traces one light ray backward from the camera. The ray bends under the acceleration
// -1.5 * h^2 * p / r^5, which gives the exact Schwarzschild null-geodesic orbit shape.
// A disk crossing adds blackbody-style light with gravitational redshift and Doppler beaming.
// The shadow, the photon ring, and the lensed images above and below the shadow come from the integration.
export const BLACK_HOLE_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uRs;
uniform float uDiskIn;
uniform float uDiskOut;
uniform float uLightRadius;
uniform float uBound;
uniform float uExposure;
uniform float uOmega;
uniform vec3 uHot;
uniform vec3 uGold;
uniform vec3 uEmber;
uniform vec3 uDeep;
// Loop counts are uniforms, so the Direct3D compiler keeps the loops as loops and does not unroll them.
uniform int uMaxSteps;
uniform int uEdgeRays;
uniform int uCrossings;
uniform int uOctaves;
uniform float uOpacity;
varying vec3 vWorld;

const float STEP_SCALE = 0.12;
const float CRITICAL_IMPACT = 2.598076;
const float FLUX_PEAK_INVERSE = 17.651;
const float FLOW_PERIOD = 9.0;
const float NOISE_ARC = 3.2;
const float NOISE_RADIAL = 26.0;
const float CLUMP_ARC = 2.2;
const float CLUMP_RADIAL = 5.0;
const float SPIRAL_PITCH = 2.4;
// Light that crosses the disk plane three or more times makes the photon ring. The ring is about
// 0.02 Schwarzschild radii wide, much thinner than one pixel at overview distance.
const float PHOTON_RING_WIDTH = 0.02;
// Most photon-ring light comes from the inner disk near its flux peak, at 49 / 36 of the inner radius.
const float PHOTON_RING_SOURCE = 1.36;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float valueNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  vec2 k = vec2(0.0, 1.0);
  float a = mix(hash13(i + k.xxx), hash13(i + k.yxx), u.x);
  float b = mix(hash13(i + k.xyx), hash13(i + k.yyx), u.x);
  float c = mix(hash13(i + k.xxy), hash13(i + k.yxy), u.x);
  float d = mix(hash13(i + k.xyy), hash13(i + k.yyy), u.x);
  return mix(mix(a, b, u.y), mix(c, d, u.y), u.z);
}

// Octaves finer than the pixel footprint fade to their mean value. This prevents shimmer at small sizes.
float turbulence(vec3 q, float footprint) {
  float sum = 0.0;
  float amp = 0.5;
  float total = 0.0;
  for (int o = 0; o < uOctaves; o++) {
    float resolved = 1.0 - smoothstep(0.3, 0.7, footprint);
    sum += amp * mix(0.5, valueNoise(q), resolved);
    total += amp;
    q = q * 2.03 + vec3(1.7, 9.2, 3.1);
    footprint *= 2.03;
    amp *= 0.5;
  }
  return sum / total;
}

// One flow layer: fine orbital streaks on a trailing spiral plus large clumps.
float flowLayer(float lr, float phase, float footprint, float seed) {
  float spiral = phase + SPIRAL_PITCH * lr;
  vec2 ring = vec2(cos(spiral), sin(spiral));
  float streaks = turbulence(vec3(ring * NOISE_ARC, lr * NOISE_RADIAL + seed), footprint * NOISE_RADIAL);
  float clumpsResolved = 1.0 - smoothstep(0.3, 0.7, footprint * CLUMP_RADIAL);
  float clumps = mix(0.5, valueNoise(vec3(ring * CLUMP_ARC, lr * CLUMP_RADIAL - seed)), clumpsResolved);
  return mix(streaks, clumps, 0.35);
}

// Keplerian shear stretches the gas into orbital streaks. Two layers restart in turn and cross-fade,
// so the shear stays bounded however long the page stays open.
float diskPattern(float r, float phi, float footprint) {
  float omega = uOmega * pow(uDiskIn / r, 1.5);
  float cycle = uTime / FLOW_PERIOD;
  float ta = fract(cycle);
  float tb = fract(cycle + 0.5);
  float wa = 1.0 - abs(2.0 * ta - 1.0);
  float lr = log(r);
  float na = flowLayer(lr, phi - omega * ta * FLOW_PERIOD, footprint, 0.0);
  float nb = flowLayer(lr, phi - omega * tb * FLOW_PERIOD, footprint, 31.0);
  return mix(nb, na, wa);
}

// Returns premultiplied disk light and opacity at radius r for one streak value.
vec4 diskShade(float r, float lz, float streak) {
  // Thin-disk flux with a zero-torque inner edge, normalized to a peak of 1.
  float xin = uDiskIn / r;
  float flux = max(xin * xin * xin * (1.0 - sqrt(xin)), 0.0) * FLUX_PEAK_INVERSE;
  float temperature = sqrt(sqrt(flux));
  // Redshift factor g = sqrt(1 - 3M / r) / (1 - omega * Lz) for a Keplerian emitter, with M = 0.5.
  // The disk turns from +x toward +z, so the photon angular momentum about the spin axis is h.y.
  float omegaK = sqrt(0.5 / (r * r * r));
  float g = sqrt(1.0 - 1.5 / r) / max(1.0 - omegaK * lz, 0.05);
  float observed = temperature * g;

  float edge = smoothstep(uDiskIn, uDiskIn * 1.15, r) * (1.0 - smoothstep(uDiskOut * 0.42, uDiskOut, r));
  float alpha = clamp(edge * mix(0.25, 1.0, streak), 0.0, 0.97);

  vec3 color = mix(uDeep, uEmber, smoothstep(0.3, 0.6, observed));
  color = mix(color, uGold, smoothstep(0.6, 0.88, observed));
  color = mix(color, uHot, smoothstep(0.88, 1.25, observed));
  // Bolometric intensity scales with the fourth power of the observed temperature.
  float o2 = observed * observed;
  vec3 light = color * (o2 * o2) * mix(0.1, 1.9, streak) * uExposure;
  return vec4(light * alpha, alpha);
}

// Disk-plane crossings of one traced ray. The first crossing is in xy of xz and the second is in zw.
struct DiskHits {
  vec4 xz;
  vec2 onDisk;
  float lz;
};

// Trace one ray backward from the camera and record its first two disk-plane crossings.
// The ray stops after two crossings. The main function adds the photon ring for later crossings,
// because point samples of that thin ring flicker.
DiskHits traceRay(vec3 cam, vec3 dir) {
  vec3 h = cross(cam, dir);
  DiskHits hits = DiskHits(vec4(0.0), vec2(0.0), h.y);
  float h2 = dot(h, h);
  vec3 p = cam;
  float crossings = 0.0;
  float camR2 = dot(cam, cam);
  if (camR2 > uBound * uBound) {
    float bc = dot(cam, dir);
    float disc = bc * bc - camR2 + uBound * uBound;
    if (disc <= 0.0 || bc >= 0.0) {
      return hits;
    }
    p = cam + dir * (-bc - sqrt(disc));
    // A straight ray can cross the disk plane before it enters the lensing sphere. That crossing is off the disk.
    if (cam.y != 0.0 && cam.y * p.y <= 0.0) {
      hits.xz.xy = cam.xz - dir.xz * (cam.y / dir.y);
      crossings = 1.0;
    }
  }
  vec3 v = dir;
  float r = length(p);
  if (r < 1.0) {
    return hits;
  }
  vec3 acc = -1.5 * h2 * p / (r * r * r * r * r);
  for (int i = 0; i < uMaxSteps; i++) {
    if (r < 1.0 || crossings > 1.5 || (r > uDiskOut && dot(p, v) > 0.0)) {
      break;
    }
    // Velocity Verlet step. The step length grows with radius and stays short near the photon sphere.
    float dt = STEP_SCALE * r * (1.0 + 0.08 * r) / length(v);
    vec3 pn = p + v * dt + 0.5 * acc * dt * dt;
    float rn = max(length(pn), 1e-4);
    vec3 accn = -1.5 * h2 * pn / (rn * rn * rn * rn * rn);
    vec3 vn = v + 0.5 * (acc + accn) * dt;
    if (p.y != 0.0 && p.y * pn.y <= 0.0) {
      vec2 x = mix(p.xz, pn.xz, p.y / (p.y - pn.y));
      float rc = length(x);
      float onDisk = step(uDiskIn, rc) * step(rc, uDiskOut);
      if (crossings < 0.5) {
        hits.xz.xy = x;
        hits.onDisk.x = onDisk;
      } else {
        hits.xz.zw = x;
        hits.onDisk.y = onDisk;
      }
      crossings += 1.0;
    }
    p = pn;
    v = vn;
    r = rn;
    acc = accn;
  }
  return hits;
}

// Returns premultiplied disk light and the opacity of one disk crossing.
// The footprint is the pixel size on the disk in Schwarzschild radii.
vec4 shadeHit(vec2 x, float lz, float footprint) {
  float r = length(x);
  float n = diskPattern(r, atan(x.y, x.x), footprint / r);
  // The contrast curve is symmetric about the noise mean, so filtered detail keeps the mean brightness.
  return diskShade(r, lz, smoothstep(0.36, 0.64, n));
}

// Returns the disk light and the remaining transmittance of one ray. The first crossing is in front of the second.
// A loop with one shadeHit call site keeps the compiled shader small.
vec4 shadeRay(DiskHits hits, vec2 footprint) {
  vec3 light = vec3(0.0);
  float trans = 1.0;
  for (int k = 0; k < uCrossings; k++) {
    bool first = k == 0;
    if ((first ? hits.onDisk.x : hits.onDisk.y) > 0.5) {
      vec4 s = shadeHit(first ? hits.xz.xy : hits.xz.zw, hits.lz, first ? footprint.x : footprint.y);
      light += trans * s.rgb;
      trans *= 1.0 - s.a;
    }
  }
  return vec4(light, trans);
}

void main() {
  vec3 cam = cameraPosition / uRs;
  vec3 dir = normalize(vWorld - cameraPosition);
  // The straight-line impact parameter equals the conserved photon angular momentum.
  vec3 h = cross(cam, dir);
  float b = length(h);
  float bw = max(fwidth(b), 1e-4);
  vec3 dx = dFdx(dir);
  vec3 dy = dFdy(dir);
  // Inside the lensing sphere, rays can point away from the black hole. Only inward rays reach the shadow.
  bool toward = dot(cam, dir) < 0.0;
  bool traced = b <= uLightRadius;
  DiskHits center = DiskHits(vec4(0.0), vec2(0.0), 0.0);
  if (traced) {
    center = traceRay(cam, dir);
  }
  // The pixel footprint on the disk is the change of the crossing position between neighbor pixels.
  // Lensed images pack more disk into one pixel. Their footprint is larger, so their fine detail fades to the mean.
  // A neighbor without the same crossing gives a large footprint, which is also safe.
  vec4 hx = dFdx(center.xz);
  vec4 hy = dFdy(center.xz);
  vec2 footprint = vec2(max(length(hx.xy), length(hy.xy)), max(length(hx.zw), length(hy.zw)));
  if (!traced) {
    discard;
  }

  // Image edges near the shadow are thinner than one pixel at overview distance.
  // More rotated-grid rays per pixel resolve them in this narrow band only.
  // Keep one call site per loop and pass loop bounds as uniforms. The Direct3D compiler inlines
  // every call and unrolls constant loops, so more call sites make the compile time much longer.
  int rays = 1;
  if (toward && bw > 0.004 && b > CRITICAL_IMPACT - 2.0 * bw && b < CRITICAL_IMPACT + 0.3 + 2.0 * bw) {
    rays = uEdgeRays;
  }
  vec4 disk = vec4(0.0);
  vec2 offset = vec2(-0.125, -0.375);
  DiskHits hits = center;
  for (int s = 0; s < rays; s++) {
    if (s > 0) {
      hits = traceRay(cam, normalize(dir + offset.x * dx + offset.y * dy));
      offset = vec2(-offset.y, offset.x);
    }
    disk += shadeRay(hits, footprint);
  }
  disk /= float(rays);

  // Photon ring: the stacked images of the disk light that orbits the black hole one or more times.
  // Box-filter the thin ring over the pixel footprint in impact parameter. This gives a smooth line at every zoom.
  // The ring keeps the Doppler shift of the photon angular momentum, so the approaching side is brighter.
  float ringCover = clamp(
    (min(b + 0.5 * bw, CRITICAL_IMPACT + PHOTON_RING_WIDTH) - max(b - 0.5 * bw, CRITICAL_IMPACT)) / bw,
    0.0, 1.0);
  if (toward && ringCover > 0.0) {
    vec4 ring = diskShade(uDiskIn * PHOTON_RING_SOURCE, h.y, 0.5);
    disk.rgb += disk.a * ring.rgb * ringCover;
    disk.a *= 1.0 - ring.a * ringCover;
  }

  float shadow = toward ? 1.0 - smoothstep(CRITICAL_IMPACT - 0.5 * bw, CRITICAL_IMPACT + 0.5 * bw, b) : 0.0;
  float alpha = max(shadow, 1.0 - disk.a);
  vec3 color = pow(vec3(1.0) - exp(-disk.rgb), vec3(1.0 / 2.2));
  // Dither lit pixels by half a code value to prevent banding in the dark gradients.
  float lit = step(0.002, max(color.r, max(color.g, color.b)));
  color += lit * (hash13(vec3(gl_FragCoord.xy, 7.0)) - 0.5) / 255.0;
  // The output is premultiplied, so one scale factor fades the light and the opacity together.
  gl_FragColor = vec4(max(color, vec3(0.0)), alpha) * uOpacity;
}
`;

// Stand-in for the ray tracer while its shader compiles: a dark shadow with a soft glow at its edge.
// This shader is small, so it compiles almost at once. It uses the same impact parameter as the ray tracer,
// so the shadow has the same size and position.
export const BLACK_HOLE_PLACEHOLDER_FRAGMENT_SHADER = `
uniform float uRs;
uniform float uLightRadius;
uniform float uOpacity;
uniform vec3 uGold;
uniform vec3 uEmber;
varying vec3 vWorld;

const float CRITICAL_IMPACT = 2.598076;

void main() {
  vec3 cam = cameraPosition / uRs;
  vec3 dir = normalize(vWorld - cameraPosition);
  float b = length(cross(cam, dir));
  float bw = max(fwidth(b), 1e-4);
  float forward = smoothstep(0.0, 0.2, -dot(cam / max(length(cam), 1e-4), dir));
  float outside = smoothstep(CRITICAL_IMPACT - 0.5 * bw, CRITICAL_IMPACT + 0.5 * bw, b);
  float outer = 1.0 - smoothstep(uLightRadius * 0.6, uLightRadius, b);
  float d = max(b - CRITICAL_IMPACT, 0.0);
  vec3 light = outside * outer * (uGold * 0.9 * exp(-d / 0.35) + uEmber * 0.25 * exp(-d / 2.5));
  vec3 color = pow(vec3(1.0) - exp(-light), vec3(1.0 / 2.2));
  gl_FragColor = vec4(color, 1.0 - outside) * (uOpacity * forward);
}
`;

// Pull each plate toward the camera in depth only so orbit rings and tethers pass behind plates without altering projected size.
export const PLATE_VERTEX_SHADER = `
uniform float uLift;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float d = length(mv.xyz);
  mv.xyz *= max(d - uLift, 0.05) / d;
  gl_Position = projectionMatrix * mv;
}
`;

export const PLATE_FRAGMENT_SHADER = `
uniform sampler2D uMap;
uniform float uSat;
uniform float uDim;
uniform float uAlpha;
uniform float uEdgeA;
uniform vec3 uEdge;
varying vec2 vUv;

void main() {
  vec3 c = texture2D(uMap, vUv).rgb;
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, uSat) * uDim;
  vec2 w = max(fwidth(vUv), vec2(0.00001));
  vec2 e = min(vUv, 1.0 - vUv) / w;
  float edge = 1.0 - smoothstep(1.0, 2.2, min(e.x, e.y));
  gl_FragColor = vec4(mix(c, uEdge, edge * uEdgeA), uAlpha);
}
`;
