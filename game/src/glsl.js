import * as THREE from 'three';

// One small tiling block of cloud noise does the work of thousands of hash calls per pixel.
// red: the noise, 0 to 1. green, blue, alpha: which way it climbs.
const noiseBlock = () => {
  const N = 64, rnd = new Float32Array(32 ** 3), v = new Float32Array(N ** 3), out = new Uint8Array(N ** 3 * 4);
  let s = 1; for (let i = 0; i < rnd.length; i++) { s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0; rnd[i] = (s >>> 0) / 4294967296; }
  const ease = t => t * t * (3 - 2 * t);
  for (const [c, a] of [[8, 0.536], [16, 0.268], [32, 0.134]]) {
    const q = N / c, g = (i, j, k) => rnd[(i % c) + 32 * ((j % c) + 32 * (k % c))];
    for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
      const i = x / q | 0, j = y / q | 0, k = z / q | 0, u = ease(x / q - i), w = ease(y / q - j), t = ease(z / q - k), L = (p, r, m) => p + (r - p) * m;
      v[o] += a * L(L(L(g(i, j, k), g(i + 1, j, k), u), L(g(i, j + 1, k), g(i + 1, j + 1, k), u), w), L(L(g(i, j, k + 1), g(i + 1, j, k + 1), u), L(g(i, j + 1, k + 1), g(i + 1, j + 1, k + 1), u), w), t);
    }
  }
  const at = (x, y, z) => v[(x & 63) + 64 * ((y & 63) + 64 * (z & 63))], b = q => Math.max(0, Math.min(255, Math.round((q * 0.8 + 0.5) * 255)));
  for (let z = 0, o = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o += 4) {
    out[o] = Math.min(255, at(x, y, z) * 255); out[o + 1] = b(at(x + 1, y, z) - at(x - 1, y, z)); out[o + 2] = b(at(x, y + 1, z) - at(x, y - 1, z)); out[o + 3] = b(at(x, y, z + 1) - at(x, y, z - 1));
  }
  const t = new THREE.Data3DTexture(out, N, N, N);
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
};

// Values every shader shares. Lights in the air: xyz and strength, then colour.
export const U = {
  uTall: { value: 720 }, // how many pixels tall the picture is drawn. Points of light need it, and it isn't the height of the window: a sharp screen draws more than that
  tN: { value: noiseBlock() }, uTime: { value: 0 }, uGust: { value: 0.4 }, uDawn: { value: 0 }, uFirst: { value: 0 },
  uMoon: { value: new THREE.Vector3(-0.8, 0.5, 0.3).normalize() },
  uGlow: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -999, 0, 0)) },
  uPalm: { value: new THREE.Vector4(0, 16, 0, 0) },                  // the first fire, as the giant sees it
  uFar: { value: 0 },                                                // and how much it fills his hand, seen from far off
  uSoft: { value: 1 },                                               // whether a point has several samples, so that something thin can cover a part of it
};

export const NOISE = /* glsl */`
uniform sampler3D tN;
float N1(vec3 p){ return texture(tN, p * .125).r; }
vec3 NG(vec3 p){ return (texture(tN, p * .125).gba - .5) * 5.; }
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
`;

// Snow on whatever faces up, dark rock where it is steep, ripples and blown snow close by
export const snowRock = ({ detail = 1, level = 0.52, giant = 0, green = 0 } = {}) => {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uSnow: { value: level }, uDetail: { value: detail }, uGiant: { value: giant }, uGreen: { value: green } }, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec3 vO;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz; vO = vW; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW; varying vec3 vWN; varying vec3 vO; uniform float uSnow, uDetail, uGiant, uGreen, uTime, uGust, uDawn; uniform vec4 uPalm; uniform float uFar; float gFace, gRock, gSpark, gBlow;\n${NOISE}`)
      .replace('#include <normal_fragment_maps>', `
        vec3 wn = normalize(vWN); float dist = length(vW - cameraPosition);
        float n1 = N1(vW * .09), n2 = N1(vec3(vW.x * .47 + vW.z * .17, vW.y * .9, vW.z * .47 - vW.x * .17));
        float up = wn.y + (n1 - .47) * .75 + (n2 - .47) * .3;
        gRock = 1. - smoothstep(uSnow - .1, uSnow + .1, up); gFace = 0.;
        if (uGiant > .5) { // he is white all over, like Lofi, with a bare blue face
          float fz = 1. - smoothstep(.80, 1.0, length((vO - vec3(-46., 194., 166.)) / vec3(37., 35., 30.)));
          gFace = smoothstep(0., .6, fz + (n2 - .5) * .25);
          float crown = smoothstep(.34, .72, wn.y + (n1 - .5) * .5 + (n2 - .5) * .55);
          gRock = mix(gRock, 1. - crown * .85, gFace);
        }
        float near = uDetail * exp(-dist * .02);
        vec3 g = NG(vW * mix(vec3(1.6, 1.6, .9), vec3(1.1, 2.4, 1.1), gRock)), g2 = NG(vW * .22 + 3.1);
        wn = normalize(wn - g * near * mix(.10, .42, gRock) - g2 * exp(-dist * .0022) * uDetail * mix(.10, .5, gRock));
        gSpark = (1. - gRock) * step(.9985, h31(floor(vW * 90.))) * exp(-dist * .2);
        gBlow = smoothstep(.5, .78, N1(vec3(vW.x * .42, vW.y * .2, vW.z * .07 + uTime * .55)) + (N1(vec3(vW.x * .1, 3., vW.z * .03 + uTime * .22)) - .47) * .7) * uGust * (1. - gRock) * exp(-dist * .016);
        normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);`)
      .replace('#include <lights_physical_fragment>', `
        vec3 rockC = mix(vec3(.055,.068,.095), vec3(.14,.16,.2), n2);
        if (uGiant > .5) { // asleep, and smiling a little
          rockC = mix(rockC, vec3(.17,.235,.37) * (.7 + .6 * n2), gFace); rockC = mix(rockC, vec3(.20,.25,.34), (1. - gFace) * .6);
          vec2 q = vec2(abs(vO.x + 46.), vO.y); float ex = q.x - 17.5, lid = abs(q.y - 193.6 - ex * ex * .036) - 1.1, lip = abs(q.y - 171.4 - q.x * q.x * .0092) - 1.;
          float ink = max(smoothstep(.9, -.4, lid + max(0., abs(ex) - 12.5) * 2.), smoothstep(.9, -.4, lip + max(0., q.x - 30.) * 2.)) * step(vO.z, 186.) * smoothstep(.1, .5, gFace); rockC *= 1. - .82 * ink; gRock = max(gRock, ink); }
        diffuseColor.rgb = mix(vec3(.80,.86,.95), rockC, gRock);
        if (uGreen > .5 && vW.z < -190.) { // over the pass: meadow, trees, a river
          float b1 = N1(vec3(vW.x * .05, 2., vW.z * .05)), tree = smoothstep(.60, .66, N1(vec3(vW.x * .30, 5., vW.z * .30)) * .5 + b1 * .62), river = smoothstep(4.5, 3., abs(vW.x + 6. - 30. * sin(vW.z * .019) - 14. * sin(vW.z * .043)));
          vec3 low = mix(mix(vec3(.13,.27,.07), vec3(.30,.44,.13), b1), vec3(.035,.10,.05), tree); low = mix(low, vec3(.62,.70,.80), river * (1. - smoothstep(4., 12., vW.y)));
          float k = smoothstep(46., 22., vW.y + (n1 - .5) * 30.); diffuseColor.rgb = mix(diffuseColor.rgb, low, k); gSpark *= 1. - k; gBlow *= 1. - k; }
        roughnessFactor = mix(.82, .95, gRock);
        #include <lights_physical_fragment>`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += gSpark * reflectedLight.directDiffuse * 5. + gBlow * (vec3(.10,.145,.23) + reflectedLight.directDiffuse * .5) * .55;
        if (uGiant > .5) { vec3 q = uPalm.xyz - vW; float r2 = dot(q, q); outgoingLight += diffuseColor.rgb * mix(vec3(.030,.046,.085), vec3(.12), uDawn) * gFace + diffuseColor.rgb * vec3(1., .42, .13) * uPalm.w * max(dot(normalize(vWN), q / sqrt(r2)), 0.) / (r2 * .0001 + .35); }
        else if (uFar > .001) { vec3 q = uPalm.xyz + vec3(0., 3., 0.) - vW; float r2 = dot(q, q); outgoingLight += diffuseColor.rgb * vec3(1., .40, .12) * uFar * (.25 + .75 * max(dot(wn, q / sqrt(r2)), 0.)) * smoothstep(42., 8., sqrt(r2)) / (r2 * .010 + .6); }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'snowrock';
  return mat;
};

// Shell fur over the white parts, plain skin for the rest. uCover is how much snow has settled on his back.
export const fur = (shell, own) => {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uShell: { value: shell }, ...own }, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; varying float vK; varying vec3 vP, vB; uniform float uShell; uniform vec3 uBlow;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; vK = kind; vP = position; vB = normal;
        float len = .072 * step(kind, .5); transformed += normalize(normal + (vec3(0., -.5, 0.) + uBlow) * uShell) * len * uShell;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vK; varying vec3 vP, vB; uniform float uShell, uCover, uTint, uFrost, uSelf, uDawn;\n${NOISE}`)
      .replace('#include <color_fragment>', `
        float isFur = 1. - smoothstep(.2, .6, vK), snowOn = smoothstep(1.02, .5, 1. - uCover + .55 * vn(vP * 7.) - .45 * vB.z - .3 * vB.y) * step(.001, uCover);
        if (uShell > 0.) { if (isFur < .5) discard;
          float strand = vn(vec3(vP.x * 74., vP.y * 22., vP.z * 74.)) * .72 + vn(vP * vec3(26., 8., 26.)) * .28;
          if (strand < uShell * .74 + .12 && snowOn < uShell) discard; }
        vec3 col = mix(vec3(.40,.48,.64), vec3(.93,.95,1.), .12 + .88 * uShell);
        if (vK > .5) col = vec3(.15,.29,.58) * (.8 + .4 * vn(vP * 30.));
        if (vK > 1.5) col = vec3(.50,.53,.60);
        if (vK > 2.5) col = vec3(.85,.88,.95);
        if (vK > 3.5) col = vec3(.01,.012,.02);
        if (vK > 4.5) col = vec3(.12,.22,.45);
        col = mix(col, vec3(.62,.74,.92), uFrost * (.35 + .5 * vn(vP * 12.)));
        diffuseColor.rgb = mix(col * mix(1., .72, uTint), vec3(.84,.89,.97), snowOn);`)
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * mix(vec3(.030,.048,.088), vec3(.16,.17,.21), uDawn) * (.55 + .45 * vB.y) * uSelf; // never quite lost in the dark\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'fur';
  return mat;
};

export const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// Cloud, storm and the glow of fires in the air. Runs at half size; colour in rgb, how much shows through in alpha.
export const AIR = /* glsl */`
precision highp float;
varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInv; uniform vec3 uCam, uMoon; uniform float uTime, uSeed, uDawn;
uniform vec4 uCloud;   // top height, softness, density, billow size
uniform vec3 uHaze;    // density, falloff height, base height
uniform vec4 uClear;   // where the air is kept clear, and how far
uniform float uVeil, uVeilZ; // the storm that hides the giant, and where it starts
uniform float uFirst;  // the first light of day on the far side of the pass, where the way out is
uniform vec4 uGlow[4]; uniform vec3 uGlowCol[4]; uniform int uSteps;
${NOISE}
// Inside the loop the detail level is worked out by hand from the step length: long steps read a blurrier noise.
// Left to the graphics card, Windows picks full detail there, which looks grainy and takes long to compile.
float NL(vec3 p, float lod){ return textureLod(tN, p * .125, lod).r; }
float coarse(float dt, float size){ return log2(max(dt * size * 4., 1.)); }
float cloud(vec3 p, float lod){
  vec3 q = p * uCloud.w + vec3(0., 0., -uTime * .02);
  float n = NL(q + NL(q * .6, lod) * .9, lod), top = uCloud.x + (n - .48) * uCloud.y * 2.6;
  return uCloud.z * smoothstep(uCloud.y * .45, -uCloud.y * .55, p.y - top) * smoothstep(.22, .62, n + .12) * smoothstep(uClear.w * .55, uClear.w * 1.25, length((p - uClear.xyz) * vec3(1., .6, 1.)));
}
void main(){
  float z = texture2D(tDepth, vUv).x;
  vec4 w = uInv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); w /= w.w;
  vec3 d = w.xyz - uCam; float L = length(d); d /= L;
  float end = z >= .999999 ? 1100. : min(L, 1100.), T = 1.; vec3 acc = vec3(0.);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed * 5.588238, vec2(.06711056, .00583715))));
  float m = dot(d, uMoon), ph = .35 + 1.5 * pow(max(m, 0.), 5.) + .25 * max(-m, 0.), prev = 0., roof = uCloud.x + uCloud.y * 2.;
  vec3 base = mix(vec3(.115,.165,.27), vec3(.42,.36,.36), uDawn), amb = mix(vec3(.012,.022,.046), vec3(.10,.11,.15), uDawn);
  for (int i = 0; i < 40; i++) { if (i >= uSteps) break;
    float f = (float(i) + j) / float(uSteps), t = end * f * f * (.35 + .65 * f), dt = max(t - prev, 0.), lod = coarse(dt, uCloud.w); prev = t; vec3 p = uCam + d * t;
    float cl = p.y < roof ? cloud(p, lod) : 0., den = uHaze.x * exp(-max(p.y - uHaze.z, 0.) / uHaze.y) + cl, lit = .55;
    if (uVeil > .001) { // a round bank of cloud, so it has no straight edge from any side
      float n = NL(vec3(p.xy * .018, p.z * .018 + uTime * .06), coarse(dt, .018)), r = length((p.xz - vec2(-30., uVeilZ + 230.)) * vec2(.92, 1.)) + (n - .47) * 70.; den += uVeil * smoothstep(230., 150., r) * smoothstep(340., 210., p.y + n * 60.) * .05 * (.45 + 1.1 * n); }
    if (cl > uCloud.z * .02) { float o = cloud(p + uMoon * uCloud.y * .6, lod); lit = .16 + 1.35 * exp(-o * uCloud.y * 1.2); }
    vec3 li = base * ph * lit + amb;
    if (uFirst > .001) { den *= 1. - .72 * uFirst * smoothstep(-182., -235., p.z); li += vec3(.34,.13,.045) * uFirst * (1. - uDawn) * smoothstep(-300., -900., p.z) * exp(-max(p.y - 10., 0.) * .011); }
    for (int k = 0; k < 4; k++) { vec3 e = p - uGlow[k].xyz; li += uGlowCol[k] * uGlow[k].w / (dot(e, e) + 2.); }
    float a = 1. - exp(-den * dt); acc += T * a * li; T *= 1. - a; if (T < .01) break;
  }
  gl_FragColor = vec4(acc, T);
}`;

// Puts the air over the picture without bleeding across edges, and draws the sky where there is nothing else
export const JOIN = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tCol, tDepth, tAir; uniform vec2 uLow; uniform mat4 uInv; uniform vec3 uCam, uMoon; uniform float uStars, uDawn, uFirst, uNear, uFar;
${NOISE}
float lin(float z){ return uNear * uFar / (uFar - z * (uFar - uNear)); }
vec3 sky(vec3 d){
  float h = max(d.y, 0.), m = max(dot(d, uMoon), 0.), east = max(dot(normalize(d.xz + 1e-5), vec2(.05, -1.)), 0.);
  vec3 c = mix(vec3(.030,.062,.125), vec3(.0045,.010,.028), pow(clamp(h * 1.5, 0., 1.), .55));
  vec3 dawn = mix(mix(vec3(1.25,.62,.30), vec3(.30,.34,.52), smoothstep(0., .28, h)), vec3(.10,.17,.36), smoothstep(.1, .8, h));
  c = mix(c, mix(vec3(.16,.2,.32), dawn, .25 + .75 * east * east), uDawn);
  float night = 1. - uDawn * .92;
  c += uFirst * night * pow(east, 5.) * (vec3(.40,.145,.045) * exp(-h * 17.) + vec3(.050,.040,.062) * exp(-h * 5.));
  c += vec3(.10,.15,.24) * (pow(m, 6.) * .32 + pow(m, 40.) * .5) * night + vec3(1.5,1.7,2.) * smoothstep(.99965, .9998, m) * night;
  float band = exp(-pow(dot(d, normalize(vec3(.55,.35,-.62))) * 3.2, 2.)), stars = uStars * night * night;
  c += vec3(.030,.038,.062) * band * smoothstep(.36, .8, N1(d * 5. + 3.)) * stars;
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? 190. : 95.; vec3 p = d * s, i = floor(p); float r = h31(i + float(k) * 17.);
    vec3 o = vec3(h31(i + 1.3), h31(i + 2.7), h31(i + 5.1)) * .6 + .2;
    c += mix(vec3(.75,.85,1.), vec3(1.,.86,.7), h31(i + 9.)) * smoothstep(.2, 0., length(fract(p) - o)) * step((k == 0 ? .982 : .991) - band * .012, r) * (k == 0 ? .55 : 1.5) * stars * smoothstep(-.02, .25, d.y);
  }
  return c;
}
void main(){
  float z = texture2D(tDepth, vUv).x, Z = lin(z);
  vec2 g = vUv * uLow - .5, b = floor(g), f = g - b; vec4 air = vec4(0.); float sum = 0.;
  for (int j = -1; j < 3; j++) for (int i = -1; i < 3; i++) {
    vec2 q = (b + vec2(i, j) + .5) / uLow, r = abs(vec2(i, j) - f); float k = max(0., 1. - r.x * .5) * max(0., 1. - r.y * .5) / (.02 + abs(lin(texture2D(tDepth, q).x) - Z) / Z);
    air += texture2D(tAir, q) * k; sum += k;
  }
  air /= max(sum, 1e-5);
  vec3 c = texture2D(tCol, vUv).rgb;
  if (z >= .999999) { vec4 w = uInv * vec4(vUv * 2. - 1., 1., 1.); c = sky(normalize(w.xyz / w.w - uCam)); }
  gl_FragColor = vec4(max(c * air.a + air.rgb, 0.), 1.);
}`;

export const DOWN = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx; uniform float uCut;
void main(){ vec3 c = texture2D(tCol, vUv).rgb * .5; for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., (i & 1) == 0 ? -1. : 1.); c += texture2D(tCol, vUv + o * uPx).rgb * .125; }
  c = min(c, vec3(24.)); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * mix(1., smoothstep(uCut * .6, uCut * 1.6, l), step(.001, uCut)), 1.); }`;
export const UP = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uPx; uniform float uGain;
void main(){ vec3 c = texture2D(tCol, vUv).rgb * 4.; for (int j = -1; j < 2; j++) for (int i = -1; i < 2; i++) if (i != 0 || j != 0) c += texture2D(tCol, vUv + vec2(i, j) * uPx).rgb * (i == 0 || j == 0 ? 2. : 1.); gl_FragColor = vec4(c / 16. * uGain, 1.); }`;

// Last step: glow, colour, frost at the edges, and the ice he wakes up in. uWhite: light that floods the picture from just below the middle outwards
export const GRADE = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tCol, tGlow; uniform vec2 uPx; uniform float uExp, uAspect, uTime, uFade, uWhite, uFrost, uIce, uIceGlow, uGrain; uniform vec3 uCrack[4]; uniform float uBreak;
${NOISE}
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
vec2 h2(vec2 p){ return vec2(h(p), h(p + 7.7)); }
// Takes the steps out of every edge (after Timothy Lottes, FXAA). The sky goes in pixel by pixel once the samples are already put together, so without this everything in front of it has a jagged outline. T: a colour, squeezed so that something very bright doesn't grow
vec3 T(vec2 p){ vec3 c = texture2D(tCol, p).rgb * uExp; return c / (1. + max(c.r, max(c.g, c.b))); }
float Y(vec3 c){ return sqrt(dot(c, vec3(.299, .587, .114))); }
vec3 soft(vec2 p){
  vec3 m = T(p); float M = Y(m), a = Y(T(p - uPx)), b = Y(T(p + vec2(uPx.x, -uPx.y))), c = Y(T(p + vec2(-uPx.x, uPx.y))), d = Y(T(p + uPx)), lo = min(M, min(min(a, b), min(c, d))), hi = max(M, max(max(a, b), max(c, d)));
  if (hi - lo > max(.03, hi * .09)) {
    vec2 e = vec2(c + d - a - b, a + c - b - d); e = clamp(e / (min(abs(e.x), abs(e.y)) + max((a + b + c + d) / 32., 1. / 128.)), -8., 8.) * uPx;
    vec3 s = T(p - e * .5), t = T(p + e * .5), A = (T(p - e / 6.) + T(p + e / 6.)) * .5, B = A * .5 + (s + t) * .25; float y = Y(B); if (M < max(Y(s), Y(t)) + .35 * (hi - lo)) m = y < lo || y > hi ? A : B; // brighter than whatever lies on both sides of it: a star, not an edge
  }
  return m / max(1. - max(m.r, max(m.g, m.b)), 1e-3) / uExp;
}
vec3 cells(vec2 p){ vec2 i = floor(p), f = fract(p), id = vec2(0.); float a = 9., b = 9.; for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), o = g + h2(i + g) - f; float d = dot(o, o); if (d < a) { b = a; a = d; id = i + g; } else if (d < b) b = d; } return vec3(sqrt(b) - sqrt(a), id); }
void main(){
  vec2 q = (vUv - .5) * vec2(uAspect, 1.), uv = vUv;
  vec3 pane = vec3(0.); float line = 0., gone = 0.;
  if (uIce > .001) {
    vec3 c1 = cells(q * 3.2 + (N1(vec3(q * 5., 1.)) - .5) * .5), c2 = cells(q * 8.5 + 4.);
    for (int i = 0; i < 4; i++) { float r = length(q - uCrack[i].xy) - (N1(vec3(q * 9., float(i))) - .5) * .3, k = smoothstep(uCrack[i].z, uCrack[i].z - .1, r);
      line = max(line, k * max(smoothstep(.035, 0., c1.x), smoothstep(.05, 0., c2.x) * smoothstep(uCrack[i].z * .55, 0., r) * .8)); }
    gone = step(h(c1.yz) * .7 + length(q) * .3, uBreak * 1.25);
    float n = N1(vec3(q * 2.2, uTime * .02)), n2 = N1(vec3(q * 7., 2.)), warm = exp(-dot(q - vec2(.22, -.12), q - vec2(.22, -.12)) * 5.);
    pane = mix(vec3(.004,.011,.026), vec3(.018,.055,.11), n) * (.5 + .8 * n2) + vec3(1.5,.46,.1) * warm * uIceGlow * (.25 + n * n2 * 1.6);
    pane += vec3(.35,.55,.8) * line * (.25 + warm * uIceGlow * 2.5);
    pane *= smoothstep(1.15, .25, length(q));
  }
  vec3 c = soft(uv) + texture2D(tGlow, uv).rgb * .5;
  c *= uExp; c *= 1. - .5 * smoothstep(.25, .95, length((vUv - .5) * vec2(uAspect * .72, 1.)));
  float fr = uFrost * smoothstep(.30, .62, length((vUv - .5) * vec2(1.25, 1.)) + (N1(vec3(q * 6., 3.)) - .5) * .35); c = mix(c, vec3(.10,.17,.27) * (.6 + N1(vec3(q * 22., 5.))), fr * .75);
  c = mix(c, pane, uIce * (1. - gone)); c += line * gone * uIce * .02;
  q.y += .13; c = aces(c * uFade + uWhite * vec3(1., .78, .50) / (dot(q, q) + .012)); float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, 1.1) + vec3(-.004, .001, .011) * (1. - l) * uFade;
  c = pow(max(c, 0.), vec3(1. / 2.2)) + (h(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * uGrain;
  gl_FragColor = vec4(c, 1.);
}`;

export const FLAME = /* glsl */`
varying vec2 vUv; uniform float uTime, uGain, uLean, uSeed; ${NOISE}
void main(){
  vec2 p = vec2((vUv.x - .5) * 2.7, vUv.y); float t = (uTime + uSeed) * 1.9, x = p.x - p.y * p.y * uLean;
  float slow = N1(vec3(x * 2.2, p.y * 1.7 - t, t * .3)) - .47, quick = vn(vec3(x * 5.5, p.y * 3.6 - t * 1.7, 4.)) - .5;
  x += (slow * 1.3 + quick * .4) * p.y * (.35 + p.y);                          // the tips whip about, the foot holds still
  float w = .60 * pow(1. - p.y, .85) * (.55 + .45 * smoothstep(0., .22, p.y)), f = 1. - abs(x) / max(w, .001);
  f -= vn(vec3(p.x * 6.5, p.y * 4.5 - t * 2.4, 9.)) * p.y * 1.15;              // gaps that run up through it, so it splits into tongues
  float edge = smoothstep(0., .26, f), mid = smoothstep(.14, .5, f), core = smoothstep(.42, .9, f) * smoothstep(.72, .1, p.y);
  vec3 c = mix(mix(vec3(1., .12, .01), vec3(1., .37, .045), mid), vec3(1., .78, .36), core);
  gl_FragColor = vec4(c * edge * smoothstep(0., .05, p.y) * smoothstep(1.35, 1.1, abs(p.x)) * uGain, 1.);
}`;
