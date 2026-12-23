export const NOISE = /* glsl */`
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(h31(i), h31(i+vec3(1,0,0)), f.x), mix(h31(i+vec3(0,1,0)), h31(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i+vec3(0,0,1)), h31(i+vec3(1,0,1)), f.x), mix(h31(i+vec3(0,1,1)), h31(i+vec3(1,1,1)), f.x), f.y), f.z); }
float fb(vec3 p){ float s = 0., a = .5; for(int i=0;i<4;i++){ s += a*vn(p); p = p*2.03 + 7.1; a *= .5; } return s; }
`;

// Snow on whatever faces up, dark rock where it is steep, fine surface detail that fades with distance
export const snowRock = (mat, u) => {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec3 vO;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvec4 wq = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvW = (modelMatrix * wq).xyz; vO = position; vec3 on = objectNormal;\n#ifdef USE_INSTANCING\non = mat3(instanceMatrix) * on;\n#endif\nvWN = normalize(mat3(modelMatrix) * on);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vWN; varying vec3 vO; uniform float uGiant; float gFace; uniform float uSnow; uniform float uDetail; float gRock; float gSpark;\n${NOISE}`)
      .replace('#include <normal_fragment_maps>', `
        vec3 wn = normalize(vWN); float dist = length(vW - cameraPosition);
        float n1 = fb(vW * .09), n2 = fb(vW * vec3(.5, .9, .5));
        float up = wn.y + (n1 - .47) * .75 + (n2 - .47) * .3;
        gRock = 1. - smoothstep(uSnow - .1, uSnow + .1, up);
        // he is white all over, like Lofi, with a bare blue face
        float fz = 1. - smoothstep(.80, 1.0, length((vO - vec3(-46., 194., 166.)) / vec3(37., 35., 30.)));
        gFace = uGiant * smoothstep(0., .6, fz + (n2 - .5) * .25);
        float crown = smoothstep(.34, .72, wn.y + (n1 - .5) * .5 + (n2 - .5) * .55);
        gRock = mix(gRock, 1. - crown * .85, gFace);
        float near = uDetail * exp(-dist * .02);
        vec3 e = vec3(.12, 0., 0.); vec3 q = vW * mix(vec3(1.6, 1.6, 1.0), vec3(1.1, 2.4, 1.1), gRock);
        float c0 = fb(q); vec3 g = vec3(fb(q + e.xyy) - c0, fb(q + e.yxy) - c0, fb(q + e.yyx) - c0) / .12;
        float far = exp(-dist * .0022);
        vec3 q2 = vW * .22; float c1 = fb(q2); vec3 g2 = vec3(fb(q2 + e.xyy) - c1, fb(q2 + e.yxy) - c1, fb(q2 + e.yyx) - c1) / .12;
        wn = normalize(wn - g * near * mix(.12, .5, gRock) - g2 * far * uDetail * mix(.12, .55, gRock));
        gSpark = (1. - gRock) * step(.9985, h31(floor(vW * 90.))) * exp(-dist * .2);
        normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);`)
      .replace('#include <color_fragment>', `#include <color_fragment>`)
      .replace('#include <lights_physical_fragment>', `
        vec3 rockC = mix(vec3(.055,.068,.095), vec3(.14,.16,.2), n2);
        rockC = mix(rockC, vec3(.105,.135,.20) * (.55 + .9 * n2), gFace); rockC = mix(rockC, vec3(.20,.25,.34), uGiant * (1. - gFace) * .6);
        diffuseColor.rgb = mix(vec3(.80,.86,.95), rockC, gRock);
        roughnessFactor = mix(.82, .95, gRock);
        #include <lights_physical_fragment>`)
      .replace('#include <opaque_fragment>', `outgoingLight += gSpark * (reflectedLight.directDiffuse) * 5.;\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'snowrock';
  return mat;
};

// Shell fur over Lofi's white parts, plain skin for the rest
export const fur = (mat, shell) => {
  mat.onBeforeCompile = s => {
    s.uniforms.uShell = { value: shell };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind; varying float vK; varying vec3 vP; varying vec3 vWN2; uniform float uShell;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; vK = kind; vP = position;
        float len = .062 * step(kind, .5); transformed += normalize(normal + vec3(0., -.55, .25) * uShell) * len * uShell; vWN2 = normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vK; varying vec3 vP; uniform float uShell;\n${NOISE}`)
      .replace('#include <color_fragment>', `
        float isFur = 1. - smoothstep(.2, .6, vK);
        if (uShell > 0.) { if (isFur < .5) discard;
          float strand = vn(vec3(vP.x * 78., vP.y * 26., vP.z * 78.)) * .72 + vn(vP * vec3(30., 9., 30.)) * .28;
          if (strand < uShell * .74 + .12) discard; }
        vec3 col = mix(vec3(.42,.5,.66), vec3(.93,.95,1.), .18 + .82 * uShell);
        if (vK > .5) col = vec3(.19,.35,.64) * (.8 + .4 * vn(vP * 30.));
        if (vK > 1.5) col = vec3(.52,.55,.62);
        if (vK > 2.5) col = vec3(.85,.88,.95);
        if (vK > 3.5) col = vec3(.01,.012,.02);
        diffuseColor.rgb = col;`);
  };
  mat.customProgramCacheKey = () => 'fur';
  return mat;
};

export const VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

// Sky, drifting cloud and the glow of the fire in the air, marched through the finished frame
export const AIR = /* glsl */`
precision highp float;
varying vec2 vUv; uniform sampler2D tCol, tDepth; uniform mat4 uInv; uniform vec3 uCam, uMoon, uFire, uFireCol; uniform float uTime, uSeed;
uniform vec4 uCloud;   // top height, softness, density, billow size
uniform vec3 uHaze;    // density, falloff height, base height
uniform float uClear;  // radius around the fire kept clear of cloud
uniform vec3 uLamp; uniform vec3 uLampCol; uniform float uStars;
uniform vec4 uEmber[6];
${NOISE}
vec3 sky(vec3 d){
  float h = max(d.y, 0.), m = max(dot(d, uMoon), 0.);
  vec3 c = mix(vec3(.030,.062,.125), vec3(.0045,.010,.028), pow(clamp(h * 1.5, 0., 1.), .55));
  c += vec3(.10,.15,.24) * (pow(m, 6.) * .32 + pow(m, 40.) * .5);
  c += vec3(1.5,1.7,2.) * smoothstep(.99965, .9998, m);
  float band = exp(-pow(dot(d, normalize(vec3(.55,.35,-.62))) * 3.2, 2.));
  float mw = fb(d * 5. + 3.); c += vec3(.030,.038,.062) * band * smoothstep(.36, .8, mw) * uStars;
  for (int k = 0; k < 2; k++) {
    float s = k == 0 ? 190. : 95.; vec3 p = d * s, i = floor(p); float r = h31(i + float(k) * 17.);
    vec3 o = vec3(h31(i + 1.3), h31(i + 2.7), h31(i + 5.1)) * .6 + .2;
    float q = length(fract(p) - o), lim = (k == 0 ? .982 : .991) - band * .012;
    c += mix(vec3(.75,.85,1.), vec3(1.,.86,.7), h31(i + 9.)) * smoothstep(.2, 0., q) * step(lim, r) * (k == 0 ? .55 : 1.5) * uStars * smoothstep(-.02, .25, d.y);
  }
  return c;
}
float cloud(vec3 p){
  vec3 q = p * uCloud.w + vec3(0., 0., -uTime * .02);
  float n = fb(q + fb(q * .6) * .9);
  float top = uCloud.x + (n - .48) * uCloud.y * 2.6;
  float r = length((p - uFire) * vec3(1., .6, 1.));
  return uCloud.z * smoothstep(uCloud.y * .45, -uCloud.y * .55, p.y - top) * smoothstep(.22, .62, n + .12) * smoothstep(uClear * .55, uClear * 1.25, r);
}
void main(){
  vec4 col = texture2D(tCol, vUv); float z = texture2D(tDepth, vUv).x;
  vec4 w = uInv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); w /= w.w;
  vec3 d = w.xyz - uCam; float L = length(d); d /= L;
  bool isSky = z >= .999999; vec3 c = isSky ? sky(d) : col.rgb;
  float end = isSky ? 1500. : L, j = fract(h31(vec3(gl_FragCoord.xy, 1.)) + uSeed), T = 1.; vec3 acc = vec3(0.);
  float m = dot(d, uMoon), ph = .35 + 1.5 * pow(max(m, 0.), 5.) + .25 * max(-m, 0.);
  const int N = 88; float prev = 0.;
  for (int i = 0; i < N; i++) {
    float f = (float(i) + j) / float(N), t = end * f * f * (.35 + .65 * f); float dt = max(t - prev, 0.); prev = t; vec3 p = uCam + d * t;
    float hz = uHaze.x * exp(-max(p.y - uHaze.z, 0.) / uHaze.y), cl = p.y < uCloud.x + uCloud.y * 2. ? cloud(p) : 0., den = hz + cl;
    if (den < 1e-6) continue;
    float lit = .55; if (cl > uCloud.z * .02) { float o = cloud(p + uMoon * uCloud.y * .45) + cloud(p + uMoon * uCloud.y * 1.1); lit = .16 + 1.35 * exp(-o * uCloud.y * .55); }
    vec3 li = vec3(.115,.165,.27) * ph * lit + vec3(.012,.022,.046);
    vec3 fd = p - uFire; li += uFireCol / (dot(fd, fd) + 2.);
    vec3 ld = p - uLamp; li += uLampCol / (dot(ld, ld) + .6);
    for (int k = 0; k < 6; k++) { vec3 e = p - uEmber[k].xyz; li += vec3(1., .36, .09) * uEmber[k].w / (dot(e, e) + 60.); }
    float a = 1. - exp(-den * dt); acc += T * a * li; T *= 1. - a; if (T < .01) break;
  }
  gl_FragColor = vec4(c * T + acc, 1.);
}`;

export const MEAN = /* glsl */`precision highp float; varying vec2 vUv; uniform sampler2D tA, tB; uniform float uK; void main(){ gl_FragColor = mix(texture2D(tA, vUv), texture2D(tB, vUv), uK); }`;

export const GRADE = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tCol; uniform float uExp; uniform float uAspect;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main(){
  vec3 c = texture2D(tCol, vUv).rgb * uExp;
  vec2 q = (vUv - .5) * vec2(uAspect * .72, 1.); c *= 1. - .55 * smoothstep(.25, .95, length(q));
  c = aces(c); float l = dot(c, vec3(.2126, .7152, .0722));
  c = mix(vec3(l), c, 1.1); c += vec3(-.004, .001, .011) * (1. - l);
  c = pow(max(c, 0.), vec3(1. / 2.2)); c += (h(gl_FragCoord.xy) - .5) * .014;
  gl_FragColor = vec4(c, 1.);
}`;

export const FLAME = /* glsl */`
varying vec2 vUv; uniform float uTime, uGain; ${NOISE}
void main(){
  vec2 p = vec2((vUv.x - .5) * 2., vUv.y);
  float t = uTime * 2.2, lean = p.y * p.y * .34;
  float n = fb(vec3((p.x - lean) * 2.3, p.y * 2.1 - t, t * .35)), n2 = vn(vec3((p.x - lean) * 6., p.y * 4.5 - t * 1.7, 4.));
  float wdt = mix(.62, .02, pow(p.y, .9)) * (.5 + n * 1.0), d = abs(p.x - lean + (n - .47) * 1.1 * p.y + (n2 - .5) * .22 * p.y);
  float b = smoothstep(wdt, wdt * .15, d) * smoothstep(0., .07, p.y) * smoothstep(1., .45, p.y + n2 * .32);
  float core = smoothstep(.55, 1., b) * smoothstep(.75, .08, p.y);
  vec3 c = mix(vec3(1., .16, .015), vec3(1., .5, .09), b); c = mix(c, vec3(1., .86, .5), core);
  gl_FragColor = vec4(c * b * uGain, 1.);
}`;
