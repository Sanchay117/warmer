// Makes the finished picture as large as the screen. Left to itself a browser only blurs it. This looks which way an edge runs, reaches along it and not across, and then brings back some of the sharpness.
// The way it reads edges comes from FidelityFX Super Resolution 1 by AMD, whose code comes with this licence:
//
// Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved.
// Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
// The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
// THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

// uIn: how large the picture is that comes in. uSharp: how much sharpness it brings back.
export const FINE = /* glsl */`
// Edges after FidelityFX Super Resolution 1, (c) 2021 Advanced Micro Devices, Inc., MIT licence
precision highp float; varying vec2 vUv; uniform sampler2D tCol; uniform vec2 uIn; uniform float uSharp, uGrain, uTime;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float Y(vec3 c){ return c.g + .5 * (c.r + c.b); }
vec3 at(ivec2 o, int x, int y, ivec2 hi){ return texelFetch(tCol, clamp(o + ivec2(x, y), ivec2(0), hi), 0).rgb; }
// Which way the brightness climbs around one point (c) and its four neighbours, and how much of an edge that is: 1 where it climbs all the way, 0 where it turns back
void edge(inout vec2 dir, inout float len, float w, float a, float b, float c, float d, float e){
  vec2 g = vec2(d - b, e - a), l = clamp(abs(g) / max(vec2(max(abs(d - c), abs(c - b)), max(abs(e - c), abs(c - a))), 1e-5), 0., 1.); dir += g * w; len += dot(l, l) * w;
}
void main(){
  vec2 p = vUv * uIn - .5, i = floor(p), q = p - i; ivec2 o = ivec2(i), hi = ivec2(uIn) - 1; float grain = (h(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * uGrain;
  // Smooth snow and open sky, which is most of it: the four nearest points say everything
  vec3 f = at(o, 0, 0, hi), g = at(o, 1, 0, hi), j = at(o, 0, 1, hi), k = at(o, 1, 1, hi), lo = min(min(f, g), min(j, k)), up = max(max(f, g), max(j, k)), room = up - lo; if (max(room.r, max(room.g, room.b)) < .012) { gl_FragColor = vec4(mix(mix(f, g, q.x), mix(j, k, q.x), q.y) + grain, 1.); return; }
  vec3 b = at(o, 0, -1, hi), c = at(o, 1, -1, hi), e = at(o, -1, 0, hi), h_ = at(o, 2, 0, hi), i_ = at(o, -1, 1, hi), l = at(o, 2, 1, hi), n = at(o, 0, 2, hi), m = at(o, 1, 2, hi);
  vec2 dir = vec2(0.); float len = 0.;
  float F = Y(f), G = Y(g), J = Y(j), K = Y(k); edge(dir, len, (1. - q.x) * (1. - q.y), Y(b), Y(e), F, G, J); edge(dir, len, q.x * (1. - q.y), Y(c), F, G, Y(h_), K);
  edge(dir, len, (1. - q.x) * q.y, F, Y(i_), J, K, Y(n)); edge(dir, len, q.x * q.y, G, J, K, Y(l), Y(m));
  float len2 = dot(dir, dir); dir = len2 < 3e-5 ? vec2(1., 0.) : dir / sqrt(len2); len *= .5; len *= len;
  vec2 far = vec2(1. + (1. / max(abs(dir.x), abs(dir.y)) - 1.) * len, 1. - .5 * len); float lob = .5 - .29 * len, end = 1. / lob;
  vec4 sum = vec4(0.), low = vec4(0.);
  #define TAP(col, right, down) { vec2 v = vec2(right, down) - q; float w = max(0., 1. - dot(v, v) * .22); low += vec4(col, 1.) * w * w; v = vec2(dot(v, dir), dot(v, vec2(-dir.y, dir.x))) * far; float d = min(dot(v, v), end), s = .4 * d - 1., a = lob * d - 1.; sum += vec4(col, 1.) * (1.5625 * s * s - .5625) * a * a; }
  TAP(b, 0., -1.) TAP(c, 1., -1.) TAP(e, -1., 0.) TAP(f, 0., 0.) TAP(g, 1., 0.) TAP(h_, 2., 0.) TAP(i_, -1., 1.) TAP(j, 0., 1.) TAP(k, 1., 1.) TAP(l, 2., 1.) TAP(n, 0., 2.) TAP(m, 1., 2.)
  vec3 r = sum.rgb / sum.a; room *= .12; gl_FragColor = vec4(clamp(r + (r - low.rgb / low.a) * uSharp, lo - room, up + room) + grain, 1.);
}`;
