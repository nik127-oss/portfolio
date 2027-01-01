/* One lamp, one macro lens. A tiny WebGL 2 renderer written for this page; no libraries.
   A scene is a GLSL function trace(): what a ray hits, and what colour is there (see scenes.js).
   Each frame: 1 the scene, 2 the lens (depth of field), 3 a blend with the last frames (fine detail), 4 the film (glow, tone, grain). */
const VERT = `#version 300 es
in vec2 p; out vec2 v; void main(){ v = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;

const HEAD = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v; out vec4 o;
uniform vec2 uRes; uniform vec3 uEye, uR, uU, uF; uniform float uTan, uTime, uFocus, uAper, uCoc;
uniform vec4 uJit;                                          // xy: part of a pixel, zw: place on the lens
uniform vec3 uLamp, uLampC, uRim; uniform vec2 uLampS; uniform float uLampA, uLampI, uAmb;
uniform vec2 uSize, uTexel; uniform sampler2D uA, uB, uC; uniform vec4 uP, uQ;
const float PI = 3.14159265;
float h11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for(int i=0;i<4;i++){ s += a*vn(p); p = p*2.03+17.1; a *= .5; } return s; }
float th(float x){ return tanh(clamp(x,-9.,9.)); }
float box1(float x,float a,float w){ float k = 1.6/w; return .5*(th((x+a)*k)-th((x-a)*k)); }
// how much of the lamp (a softbox of half size s, turned by a) a shiny surface sees: a box, blurred by the roughness
float softbox(vec3 P,vec3 R,vec3 C,vec2 s,float a,vec2 rough){
  if(R.z<=0.) return 0.; float t = (C.z-P.z)/max(R.z,1e-3);
  vec2 q = P.xy+R.xy*t-C.xy; float c = cos(a), n = sin(a); q = vec2(c*q.x+n*q.y,-n*q.x+c*q.y);
  vec2 w = rough*t+.02*t; return box1(q.x,s.x,w.x)*box1(q.y,s.y,w.y); }
vec3 fres(vec3 f0,float c){ return f0+(1.-f0)*pow(clamp(1.-c,0.,1.),5.); }
float rbox(vec2 p,vec2 b,float r){ vec2 q = abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float aa(float d,float px){ return clamp(.5-d/max(px,1e-5),0.,1.); }
// distance between a ray and a piece of line; u: how far along the ray, q: where on the line
float seg(vec3 ro,vec3 rd,vec3 a,vec3 b,out float u,out float q){
  vec3 ab = b-a, w = ro-a; float A = dot(ab,ab), B = dot(ab,rd), D = dot(rd,w), E = dot(ab,w);
  q = clamp((E-B*D)/max(A-B*B,1e-5),0.,1.); u = max(dot(a+ab*q-ro,rd),0.); return length(ro+rd*u-a-ab*q); }
bool ball(vec3 ro,vec3 rd,vec3 c,float r,out float t0,out float t1){
  vec3 w = ro-c; float b = dot(w,rd), h = b*b-dot(w,w)+r*r; if(h<0.) return false; h = sqrt(h); t0 = -b-h; t1 = -b+h; return t1>0.; }
vec3 spec(float x){                                         // the colour of light, 0 violet .. 1 deep red
  vec3 a = vec3(3.5458,2.8656,2.4100)*(x-vec3(.6954,.4923,.2770)), b = vec3(3.9030,3.2118,3.9658)*(x-vec3(.1174,.8676,.6607));
  return clamp(1.-a*a-vec3(.0232,.1591,.5352),0.,1.)+clamp(1.-b*b-vec3(.8489,.8844,.7394),0.,1.); }
`;
const MAIN = `
vec4 trace(vec3 ro,vec3 rd,float sp);                       // colour, and how far the ray went
void main(){
  vec2 q = (v*2.-1.+uJit.xy*2./uRes)*vec2(uRes.x/uRes.y,1.)*uTan; vec3 d = normalize(uF+q.x*uR+q.y*uU);
  vec3 f = uEye+d*(uFocus/dot(d,uF)), e = uEye+(uR*uJit.z+uU*uJit.w)*uAper*uFocus*2.*uTan; d = normalize(f-e);
  vec4 c = trace(e,d,uTan*2./uRes.y); float z = max(dot(e+d*c.w-uEye,uF),1e-3);
  c.rgb = max(c.rgb,0.); c.rgb *= min(1.,14./max(max(c.r,max(c.g,c.b)),1e-3));
  o = vec4(c.rgb,clamp(uAper*uCoc*(1.-uFocus/z),-1.,1.)); }`;

const LENS = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uS; uniform vec2 uRes; uniform float uMax, uTurn;
void main(){ vec2 g = gl_FragCoord.xy;                      // each pixel looks around in its own order: an even one while things move, a random one while a picture settles
  float n = uTurn<64.?fract(52.9829189*fract(dot(g+5.588238*uTurn,vec2(.06711056,.00583715)))):fract(sin(dot(g+uTurn*17.31,vec2(12.9898,78.233)))*43758.5453), n2 = fract(n*13.7+uTurn*.7548777);
  vec4 c = textureLod(uS,v,0.); float asp = uRes.x/uRes.y, cc = abs(c.a), w = mix(1.,.1,smoothstep(.0015,.008,cc)); vec3 s = c.rgb*w;
  float lod = clamp(log2(max(uMax*uRes.y/9.,1.))-.1,0.,3.);
  for(int i=1;i<TAPS;i++){ float r = sqrt((float(i)-.5+n2)/float(TAPS))*uMax, a = float(i)*2.39996323+6.2831853*n; vec2 q = v+vec2(cos(a),sin(a))*vec2(r/asp,r);
    vec4 t = textureLod(uS,q,lod); float tc = abs(t.a); if(t.a>c.a) tc = min(tc,cc*1.6);   // what lies behind does not leak over what is sharp
    float k = smoothstep(r-.0025,r+.0025,tc); s += t.rgb*k; w += k; }
  o = vec4(s/w,1.); }`;

const MIX = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uS, uH; uniform float uK, uTrim;
void main(){ vec3 s = textureLod(uS,v,0.).rgb, h = textureLod(uH,v,0.).rgb;
  if(uTrim>0.){ vec3 lo = s, hi = s; ivec2 g = ivec2(gl_FragCoord.xy), e = textureSize(uS,0)-1;      // things move fast: the old picture may only keep colours that are still here, so nothing leaves a trail
    for(int i=0;i<9;i++){ vec3 t = texelFetch(uS,clamp(g+ivec2(i%3-1,i/3-1),ivec2(0),e),0).rgb; lo = min(lo,t); hi = max(hi,t); } h = mix(h,clamp(h,lo,hi),uTrim); }
  o = vec4(mix(h,s,uK),1.); }`;

const FILM = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform sampler2D uS; uniform vec2 uRes; uniform float uSeed, uGlow, uExp;
float h(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
vec3 tone(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
void main(){ vec3 c = textureLod(uS,v,0.).rgb, g = vec3(0.); float w = 0., lod = log2(max(uRes.y/34.,1.));
  for(int i=0;i<14;i++){ float a = float(i)*2.39996, r = sqrt(float(i)+.5)/3.7*.07; vec2 q = v+vec2(cos(a),sin(a))*vec2(r*uRes.y/uRes.x,r);
    float k = exp(-float(i)/6.); g += k*textureLod(uS,q,lod).rgb; w += k; }
  c = pow(tone((c+g/w*uGlow)*uExp),vec3(1./2.2)); c += (h(gl_FragCoord.xy+uSeed*61.)-.5)*.014;
  o = vec4(max(c,vec3(5.,6.,7.)/255.),1.); }`;                // black is the colour of the page, so a picture has no edge

export function Lamp(cv, opt = {}) {
  const gl = cv.getContext('webgl2', { antialias: false, alpha: false, depth: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !opt.anyway, preserveDrawingBuffer: !!opt.keep });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  const par = gl.getExtension('KHR_parallel_shader_compile'); if (!par && !opt.anyway) return null;    // without it, preparing a picture would freeze the page for a moment
  const { VERTEX_SHADER, FRAGMENT_SHADER, TEXTURE_2D, FRAMEBUFFER } = gl;

  const shader = (t, s) => { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); return h; };
  const vert = shader(VERTEX_SHADER, VERT);
  const program = src => { const p = gl.createProgram(), f = shader(FRAGMENT_SHADER, src); gl.attachShader(p, vert); gl.attachShader(p, f); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); return { p, f, u: null }; };
  const linked = P => !par || gl.getProgramParameter(P.p, par.COMPLETION_STATUS_KHR);          // true once the driver has finished, without waiting for it
  const names = P => { if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) throw new Error(gl.getShaderInfoLog(P.f) || gl.getProgramInfoLog(P.p));
    P.u = {}; for (let i = 0, n = gl.getProgramParameter(P.p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(P.p, i); P.u[a.name] = [gl.getUniformLocation(P.p, a.name), a.type]; } return P.u; };

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const lensP = program(LENS.replaceAll('TAPS', opt.taps || 40)), mixP = program(MIX), filmP = program(FILM);

  const filter = (min, mag) => { gl.texParameteri(TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag); gl.texParameteri(TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  const picture = img => { const t = gl.createTexture(); gl.bindTexture(TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, img); gl.generateMipmap(TEXTURE_2D); filter(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR); return t; };
  const blank = gl.createTexture(); gl.bindTexture(TEXTURE_2D, blank); gl.texImage2D(TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); filter(gl.NEAREST, gl.NEAREST);

  const target = (w, h, fmt, mip) => { const t = gl.createTexture(); gl.bindTexture(TEXTURE_2D, t); gl.texStorage2D(TEXTURE_2D, mip ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1, fmt, w, h);
    mip ? filter(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR) : filter(gl.NEAREST, gl.NEAREST);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(FRAMEBUFFER, f); gl.framebufferTexture2D(FRAMEBUFFER, gl.COLOR_ATTACHMENT0, TEXTURE_2D, t, 0); return { t, f }; };
  const free = b => { for (const x of b) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } };

  let W = 0, H = 0;
  const pass = (P, to, val) => { gl.bindFramebuffer(FRAMEBUFFER, to); gl.viewport(0, 0, W, H); gl.useProgram(P.p); let n = 0; const u = P.u || names(P);
    for (const k in u) { const [l, t] = u[k], x = val[k];
      if (t === gl.SAMPLER_2D) { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(TEXTURE_2D, x || blank); gl.uniform1i(l, n++); }
      else if (x != null) t === gl.FLOAT ? gl.uniform1f(l, x) : t === gl.FLOAT_VEC2 ? gl.uniform2fv(l, x) : t === gl.FLOAT_VEC3 ? gl.uniform3fv(l, x) : gl.uniform4fv(l, x); }
    gl.drawArrays(gl.TRIANGLES, 0, 3); };
  const mips = t => { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(TEXTURE_2D, t); gl.generateMipmap(TEXTURE_2D); };

  const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0), unit = a => { const l = Math.hypot(...a); return a.map(x => x / l); };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

  const scenes = {}, bufs = {}; let clock = 0;
  const shoot = (S, s, b, jit, coc, blur, turn) => {
    const F = unit(sub(s.at, s.eye)), R = unit(cross(F, s.up || [0, 0, 1])), U = cross(R, F);
    pass(S.P, b[0].f, { uRes: [W, H], uSize: s.size || [1, 1], uTexel: S.texel, uEye: s.eye, uR: R, uU: U, uF: F, uTan: Math.tan(s.fov * Math.PI / 360), uTime: s.time || 0, uFocus: dot(sub(s.focus || s.at, s.eye), F), uAper: s.aper || 0, uCoc: coc,
      uLamp: s.lamp || [0, 0, 1], uLampS: s.lampS || [1, 1], uLampA: s.lampA || 0, uLampI: s.lampI ?? 1, uLampC: s.lampC || [1, .95, .88], uRim: s.rim || [0, 0, 0], uAmb: s.amb ?? .012,
      uA: S.T[0], uB: S.T[1], uC: S.T[2], uP: s.p || [0, 0, 0, 0], uQ: s.q || [0, 0, 0, 0], uJit: jit });
    mips(b[0].t); pass(lensP, b[1].f, { uS: b[0].t, uRes: [W, H], uMax: (s.blur || .03) * blur, uTurn: turn }); };
  const develop = (s, t, seed) => { mips(t); pass(filmP, null, { uS: t, uRes: [W, H], uSeed: seed, uGlow: s.glow ?? .12, uExp: s.exp ?? 1 }); };

  return { gl,
    async add(name, src, images, rest = () => {}) { const im = images[0] || { width: 1, height: 1 }, S = { P: program(HEAD + src + MAIN), T: [], texel: [1 / im.width, 1 / im.height] };
      for (const i of images) { S.T.push(picture(i)); await rest(); } scenes[name] = S; },
    ready(name) { const S = scenes[name]; return !!S && [S.P, lensP, mixP, filmP].every(linked); },
    // draw one frame of picture `id` into the lower left corner of the canvas. fresh: how much of it is new, the rest is what was there before.
    // looks: how many times the scene is drawn for it, each a little different. trim: how far the old picture is held back (see MIX)
    draw(id, name, s, w, h, fresh = 1, looks = 1, trim = 0) { const S = scenes[name]; W = w; H = h; if (cv.width < w || cv.height < h) { cv.width = Math.max(cv.width, w); cv.height = Math.max(cv.height, h); }
      let b = bufs[id], was = null; if (b && (b.w !== w || b.h !== h)) { was = b; b = null; }                            // another size: go on from the old picture
      if (!b) { const old = Object.keys(bufs).filter(k => k !== id); if (old.length > 2) { const k = old.sort((x, y) => bufs[x].at - bufs[y].at)[0]; free(bufs[k].t); delete bufs[k]; }
        b = bufs[id] = { w, h, n: was ? was.n : 0, t: [target(w, h, gl.RGBA16F, true), target(w, h, gl.RGBA16F), target(w, h, gl.RGBA16F, true), target(w, h, gl.RGBA16F, true)] }; }
      b.at = ++clock; const [A, B, C, D] = b.t, same = was && Math.abs(was.w * h / (was.h * w) - 1) < .03, part = (b.n && (!was || same) ? fresh : 1) / looks; let now;
      for (let j = 0; j < looks; j++) { const i = b.n++, a = i * 2.39996323, r = Math.sqrt((i * .6180339887) % 1) * .55, last = same && !j ? was.t[i % 2 ? 3 : 2] : i % 2 ? D : C; now = i % 2 ? C : D;
        shoot(S, s, [A, B], [(i * .7548776662) % 1 - .5, (i * .569840291) % 1 - .5, r * Math.cos(a), r * Math.sin(a)], .85, 1, fresh < .36 ? 64 + i % 512 : i % 64);
        pass(mixP, now.f, { uS: B.t, uH: last.t, uK: part / (1 - part * (looks - 1 - j)), uTrim: j ? 0 : trim }); }
      develop(s, now.t, b.n * .37 % 1); if (was) free(was.t); },
    // milliseconds this graphics card needs for one frame: the best of a few, because a resting card takes a moment to wake up
    async time(name, s, w, h, rest) { const px = new Uint8Array(4), done = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); let best = 1e4;
      for (let i = 0; i < 7; i++) { done(); const t = performance.now(); this.draw('test', name, s, w, h); done(); const ms = performance.now() - t; if (i) best = Math.min(best, ms); if (i && ms > 80) break; await rest(); }
      free(bufs.test.t); delete bufs.test; return best; },
    // a still picture: n places on the lens, added together (this made the pictures in img/)
    still(name, s, w, h, n, step = () => {}) { const S = scenes[name]; W = w; H = h; cv.width = w; cv.height = h; const b = [target(w, h, gl.RGBA16F, true), target(w, h, gl.RGBA16F, true)], c = [target(w, h, gl.RGBA32F), target(w, h, gl.RGBA32F)]; let i = 0;
      const one = () => { const r = Math.sqrt((i + .5) / n), a = i * 2.39996323; shoot(S, s, b, [(i * .7548776662) % 1 - .5, (i * .569840291) % 1 - .5, r * Math.cos(a), r * Math.sin(a)], 1.5 / Math.sqrt(n), Math.min(1, 1.6 / Math.sqrt(n)), 64 + i);
        pass(mixP, c[i % 2].f, { uS: b[1].t, uH: c[(i + 1) % 2].t, uK: 1 / (i + 1), uTrim: 0 }); gl.finish(); i++; };
      return { more(k) { while (k-- && i < n) one(); return i < n; }, end() { pass(mixP, b[1].f, { uS: c[(i - 1) % 2].t, uH: null, uK: 1, uTrim: 0 }); develop(s, b[1].t, 0); free(b); free(c); } }; },
    drop() { for (const k in bufs) { free(bufs[k].t); delete bufs[k]; } },
  };
}
