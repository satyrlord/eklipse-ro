export const DISK_VERTEX_SHADER = `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const DISK_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uInner;
uniform float uOuter;
uniform vec3 uHot;
uniform vec3 uGold;
uniform vec3 uEmber;
uniform vec3 uDeep;
varying vec3 vWorld;

void main() {
  vec2 q = vWorld.xz;
  float r = length(q);
  float t = clamp((r - uInner) / (uOuter - uInner), 0.0, 1.0);
  float a = atan(q.y, q.x);
  float ph = a - uTime * 2.2 * pow(r, -1.5);
  float s = 0.56
    + 0.17 * sin(ph * 3.0 + r * 4.1)
    + 0.13 * sin(ph * 7.0 - r * 7.3 + 1.7)
    + 0.09 * sin(ph * 13.0 + r * 11.0 + 0.4)
    + 0.07 * sin(r * 23.0);
  vec3 col = mix(uHot, uGold, smoothstep(0.0, 0.25, t));
  col = mix(col, uEmber, smoothstep(0.2, 0.6, t));
  col = mix(col, uDeep, smoothstep(0.55, 1.0, t));
  float inten = pow(1.0 - t, 1.4) * smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.82, 1.0, t));
  vec3 toCam = normalize(cameraPosition - vWorld);
  vec2 tng = vec2(-q.y, q.x) / max(r, 0.001);
  float d = dot(vec3(tng.x, 0.0, tng.y), toCam);
  float beam = clamp(pow(1.0 + 0.62 * d, 2.4), 0.12, 3.2);
  gl_FragColor = vec4(col * inten * s * beam * 1.35, 1.0);
}
`;

export const GLOW_VERTEX_SHADER = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const GLOW_FRAGMENT_SHADER = `
uniform float uTime;
uniform float uTilt;
uniform vec3 uHot;
uniform vec3 uGold;
uniform vec3 uEmber;
varying vec2 vUv;

void main() {
  vec2 p = (vUv - 0.5) * 10.0;
  float d = length(p);
  float ang = atan(p.y, p.x);
  float dop = 0.6 + 0.55 * cos(ang);
  float ring = exp(-pow((d - 1.05) / 0.045, 2.0));
  float halo = exp(-pow((d - 1.15) / 0.55, 2.0)) * 0.16;
  float band = smoothstep(1.12, 1.3, d) * (1.0 - smoothstep(1.45, 2.3, d));
  float arc = band * (smoothstep(-0.35, 0.85, sin(ang)) + smoothstep(0.45, 1.0, -sin(ang)) * 0.4);
  arc *= dop * (0.9 + 0.1 * sin(ang * 9.0 - uTime * 0.7)) * uTilt;
  vec3 col = uHot * ring * (0.7 + 0.5 * dop) + uGold * halo + mix(uEmber, uGold, 0.55) * arc * 0.7;
  col *= 1.0 - smoothstep(3.0, 5.0, d);
  gl_FragColor = vec4(col, 1.0);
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
