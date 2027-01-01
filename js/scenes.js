/* The pictures. Each scene is a GLSL function trace(where a ray starts, its direction, the size of a pixel)
   that returns a colour and how far the ray went. POSES says where the camera and the lamp are. */
export const SCENES = {};

/* The UART as it was laid out: thin metal layers over the cells. Every ray crosses the layers from the top down.
   Textures: A = cells, metal 1, metal 2. B = metal 3, metal 4. C = metal 8, metal 9 (power).
   uP.x: how much of the power layers is there. uP.y: seen from far away, where a wire is only a few pixels wide (1; 2 in a picture drawn at twice its size). uQ: the same as uP.x for metal 1, 2, 3 and 4. */
SCENES.chip = { images: ['chip-a.webp', 'chip-b.webp', 'chip-c.webp'], glsl: `
vec2 uv(vec2 p){ return vec2(p.x/uSize.x,1.-p.y/uSize.y); }
float there(int k){ return k<2?uP.x:k==2?uQ.w:k==3?uQ.z:k==4?uQ.y:uQ.x; }
float rest(int k){ return k==0?70.:k==1?52.:k==2?29.:k==3?21.:k==4?13.:5.; }          // height over the silicon
float high(int k){ return rest(k)+(1.-there(k))*46.; }                                 // a layer comes down into its place
float thick(int k){ return k<2?12.:k==5?3.2:3.6; }
float cells(vec2 p,float l){ return textureLod(uA,uv(p),l).r; }
float M(int k,vec2 p,float l){ vec2 u = uv(p);
  if(k==0) return textureLod(uC,u,max(l-1.,0.)).g; if(k==1) return textureLod(uC,u,max(l-1.,0.)).r;
  if(k==2) return textureLod(uB,u,l).g;            if(k==3) return textureLod(uB,u,l).r;
  if(k==4) return textureLod(uA,u,l).b;            return textureLod(uA,u,l).g; }
vec3 metal(int k){ return k==0?vec3(1.,.80,.58):k==1?vec3(.98,.70,.46):k==2?vec3(1.,.90,.74):k==3?vec3(1.,.78,.50):k==4?vec3(.98,.62,.40):vec3(.92,.50,.34); }
vec3 film(float t,float c){ float s = sqrt(1.-(1.-c*c)/2.1316); return .5+.5*cos(18.347*t*s/vec3(640.,535.,450.)); }   // colours of a thin film
vec4 trace(vec3 ro,vec3 rd,float sp){
  if(rd.z>-1e-3) return vec4(0.,0.,0.,1e4);
  float t0 = -ro.z/rd.z, mm = 1./(uTexel.x*uSize.x), T = 1., top = 0.; vec3 G = ro+rd*t0, V = -rd, col = vec3(0.), lc = uLampC*uLampI;
  float px0 = t0*sp/max(.12,V.z); bool away = uP.y>.5;
  for(int k=0;k<6;k++){ float on = there(k); if(on<.004) continue;
    float zk = high(k), th0 = thick(k), t = (zk-ro.z)/rd.z; vec3 P = ro+rd*t;
    if(P.x<-2.||P.y<-2.||P.x>uSize.x+2.||P.y>uSize.y+2.) continue;
    float px = px0*t/t0, lod = max(0.,log2(px*mm)-.3), a = M(k,P.xy,lod);
    vec3 W = P+rd*(th0/V.z); float side = 0.;              // the side of a wire: where the ray meets it on its way down
    if(away){ W = P; for(int j=1;j<5;j++){ vec3 w = P+rd*(th0/V.z*float(j)*.25); float m = M(k,w.xy,lod); if(m>side+.12) W = w; side = max(side,m); } }
    else side = max(M(k,W.xy,lod),M(k,(P.xy+W.xy)*.5,lod));
    float A = max(a,side); if(A<.01) continue;
    float up = clamp(a/A,0.,1.); A *= on;
    // the surface: edges from the layer itself, a little grain
    float e = max(px*1.2,.42), le = max(lod,log2(e*mm)), soft = clamp(1.1/px,0.,1.); vec2 dx = vec2(e,0.), dy = vec2(0.,e), q = P.xy*.9;
    vec2 g = vec2(M(k,P.xy+dx,le)-M(k,P.xy-dx,le),M(k,P.xy+dy,le)-M(k,P.xy-dy,le)), gw; float rise = .35;
    if(away){ float ew = max(max(e,1.1),th0*length(rd.xy)/V.z*.27); le = max(le,log2(ew*mm)); dx.x = dy.y = ew; rise = .2; }
    gw = vec2(M(k,W.xy+dx,le)-M(k,W.xy-dx,le),M(k,W.xy+dy,le)-M(k,W.xy-dy,le)); gw *= away?1./(length(gw)+.04):2.2;
    vec2 gr = (vec2(vn(q*2.6+float(k)*7.),vn(q*2.6+31.+float(k)*3.))-.5)*.022*soft+(vec2(vn(q*.02),vn(q*.02+9.))-.5)*.018;
    vec3 N = normalize(mix(normalize(vec3(-gw,rise)),normalize(vec3(-g*.85*soft-gr,1.)),up)), R = reflect(rd,N), L = normalize(uLamp-P);
    float nv = max(dot(N,V),.04), nl = max(dot(N,L),0.), sh = 1., ao = 1.;
    for(int j=0;j<k;j++){ float oj = there(j); if(oj<.004) continue; float dz = high(j)-zk; vec2 Q = P.xy+L.xy*dz/max(L.z,.25);   // shadows of what lies above, softer the higher it is
      sh *= 1.-.82*oj*M(j,Q,log2(max(dz*.32,.5)*mm)); ao *= 1.-.45*oj*M(j,P.xy,log2(max(dz*.9,1.)*mm)); }
    float fall = 1./(1.+pow(length((uLamp.xy-P.xy)/uLampS/1.7),2.)); vec3 m = metal(k), F = fres(m,nv);
    float s1 = softbox(P,R,uLamp,uLampS,uLampA,vec2(.13)), s2 = softbox(P,R,uLamp,uLampS*1.5,uLampA,vec2(.5));
    vec3 c = F*(s1*1.25+s2*.42*sh)*lc*mix(sh,1.,.35)*mix(.55,1.,up)+m*(.10*nl*sh+(away?.03*(1.-up):0.))*fall*lc+m*(uAmb*ao)+uRim*F*pow(1.-nv,2.)*ao*(.4+.6*up);
    c *= mix(vec3(1.),film(330.+70.*float(k)+60.*(.5+.5*sin(P.x*.021+P.y*.013+float(k))),nv)*1.5+.18,.10);
    if(away){ float hi = max(c.r,max(c.g,c.b)), cap = mix(14.,1.15,smoothstep(.15,.5,px*uP.y)), knee = .5*cap; if(hi>knee) c *= (knee+(cap-knee)*(1.-exp((knee-hi)/(cap-knee))))/hi; }   // a glint thinner than a pixel may not shine too brightly, or the wire looks like a row of dots
    col += T*A*c; if(top==0.&&T*A>.35) top = zk; T *= 1.-A; if(T<.02) break; }
  vec2 e2 = min(G.xy,uSize-G.xy);
  if(T>.02&&min(e2.x,e2.y)>0.){ vec2 p = G.xy; vec3 P = vec3(p,0.); float lod = max(0.,log2(px0*mm)-.3), c0 = cells(p,lod);                // the cells
    float e = max(px0*1.2,.5), le = max(lod,log2(e*mm)), soft = clamp(1.2/px0,0.,1.), cell = smoothstep(.05,.3,c0); vec2 g = vec2(cells(p+vec2(e,0.),le)-cells(p-vec2(e,0.),le),cells(p+vec2(0.,e),le)-cells(p-vec2(0.,e),le));
    vec3 N = normalize(vec3(-g*.55*soft-(vec2(vn(p*.13),vn(p*.13+5.))-.5)*.022*cell,1.)), R = reflect(rd,N), L = normalize(uLamp-P); float nv = max(dot(N,V),.04), nl = max(dot(N,L),0.), sh = 1., ao = 1.;
    for(int j=0;j<6;j++){ float oj = there(j); if(oj<.004) continue; float dz = high(j); sh *= 1.-.8*oj*M(j,p+L.xy*dz/max(L.z,.25),log2(max(dz*.32,.5)*mm)); ao *= 1.-.4*oj*M(j,p,log2(max(dz*.9,1.)*mm)); }
    float fall = 1./(1.+pow(length((uLamp.xy-p)/uLampS/1.7),2.)), kind = c0>.72?166.:c0>.45?345.:214.;
    vec3 f = film(kind+36.*(mix(vn(p*.006),fbm(p*.010),cell)-.5),nv); f = mix(vec3(dot(f,vec3(.3,.5,.2))),f,.62)*vec3(.80,.95,1.10);
    float s1 = softbox(P,R,uLamp,uLampS,uLampA,vec2(.10)), s2 = softbox(P,R,uLamp,uLampS*1.6,uLampA,vec2(.45)); vec3 b = mix(vec3(.010,.012,.018),f*.13,cell);
    col += T*(b*(s2*1.5*sh+.35*nl*fall*sh)*lc+fres(vec3(.10),nv)*mix(vec3(.6,.8,1.),f*1.4,.85)*s1*lc*mix(sh,1.,.2)*mix(.34,.9,cell)+b*uAmb*ao*2.+uRim*fres(vec3(.06),nv)*f*ao); }
  return vec4(col,(top-ro.z)/rd.z); }` };

/* The PPM demodulator board, from its Gerber files. Texture: R = copper, G = openings in the green coat, B = white printing (1), nothing (.5), holes (0). */
SCENES.board = { images: ['board.webp'], glsl: `
vec3 T(vec2 p,float l){ return textureLod(uA,vec2(p.x/uSize.x,1.-p.y/uSize.y),l).rgb; }
vec3 face(vec3 P,vec3 V,float px){
  vec2 p = P.xy, e2 = min(p,uSize-p); float mm = 1./(uTexel.x*uSize.x), lod = max(0.,log2(px*mm)-.35), edge = min(e2.x,e2.y);
  vec3 a = T(p,lod), lc = uLampC*uLampI; float cu = a.r, open = smoothstep(.3,.7,a.g), ink = clamp(a.b*2.-1.,0.,1.), hole = clamp(1.-a.b*2.,0.,1.);
  // relief: copper under the coat is soft, bare pads are sharp, printing is a thin film on top
  float ls = max(lod,1.6), e = exp2(ls)/mm, fade = clamp(.13/px,0.,1.); vec3 gx = (T(p+vec2(e,0.),ls)-T(p-vec2(e,0.),ls))/(2.*e), gy = (T(p+vec2(0.,e),ls)-T(p-vec2(0.,e),ls))/(2.*e);
  vec2 g = (vec2(gx.r,gy.r)*.050+vec2(gx.b,gy.b)*.020-vec2(gx.g,gy.g)*.018)*mix(.35,1.,fade), w = p*2.1*PI;
  vec2 weave = vec2(cos(w.x)*sin(w.y),sin(w.x)*cos(w.y))*(1.-cu)*.012*(1.-a.g)*fade, slow = (vec2(vn(p*1.3),vn(p*1.3+40.))-.5)*.012, fine = (vec2(vn(p*46.),vn(p*46.+9.))-.5)*.10*a.g*cu*fade;
  vec2 en = vec2(step(e2.x,e2.y)*sign(p.x-uSize.x*.5),step(e2.y,e2.x)*sign(p.y-uSize.y*.5));
  vec3 N = normalize(normalize(vec3(-g-weave-slow-fine,1.))+vec3(en*smoothstep(.35,0.,edge)*1.2,0.)), R = reflect(-V,N), L = normalize(uLamp-P);
  float nv = max(dot(N,V),.03), nl = max(dot(N,L),0.), fall = 1./(1.+pow(length((uLamp.xy-p)/uLampS/1.5),2.));
  vec3 coat = mix(vec3(.0012,.012,.008),vec3(.0022,.042,.026),cu)*(.92+.16*sin(w.x)*sin(w.y)*(1.-cu)*fade);
  float s1 = softbox(P,R,uLamp,uLampS,uLampA,vec2(.055)), s2 = softbox(P,R,uLamp,uLampS*1.6,uLampA,vec2(.42));
  vec3 c = coat*(nl*fall*lc*.75+uAmb)+fres(vec3(.04),nv)*s1*lc*.34+coat*s2*lc*1.9*cu;
  vec3 gold = fres(vec3(1.,.70,.30),nv), bare = vec3(.10,.085,.035)*(nl*fall*lc*.6+uAmb);
  float s3 = softbox(P,R,uLamp,uLampS,uLampA,vec2(.16+.05*h21(floor(p*140.)))), s4 = softbox(P,R,uLamp,uLampS*1.8,uLampA,vec2(.55));
  c = mix(c,mix(bare,gold*(s3*lc*1.05+s4*lc*.40+uAmb*1.3+.02),cu),open);
  c = mix(c,vec3(.78,.76,.70)*(nl*fall*lc*.62+s2*lc*.30+uAmb*1.6),ink*.94*(1.-open));
  c = mix(c,vec3(.0015)+gold*.10*clamp(-g.y*8.,0.,1.)*uLampI*fall,smoothstep(.35,.75,hole));
  return c+uRim*pow(1.-nv,4.)*.6; }
vec3 cut(vec3 P,vec3 N){ vec3 L = uLamp-P; float fall = 1./(1.+pow(length((uLamp.xy-P.xy)/uLampS/1.5),2.)), h = -P.z/1.57;   // the cut edge: glass fibre between two coats
  vec3 c = mix(vec3(.16,.125,.050),vec3(.10,.08,.035),.5+.5*sin(h*44.)); c = mix(c,vec3(.004,.05,.03),step(h,.05)+step(.95,h)); return c*(max(dot(N,normalize(L)),0.)*.7+.25)*fall*uLampI+c*uAmb; }
vec4 trace(vec3 ro,vec3 rd,float sp){
  if(rd.z>-1e-3) return vec4(0.,0.,0.,1e4); float t = -ro.z/rd.z, px = t*sp/max(.12,-rd.z); vec3 P = ro+rd*t;
  vec2 b = abs(P.xy-uSize*.5)-uSize*.5; float off = max(b.x,b.y); vec3 c = vec3(0.);
  if(off>0.) for(int i=0;i<2;i++){ float at = ro[i]<uSize[i]*.5?0.:uSize[i], u = (at-ro[i])/rd[i]; vec3 Q = ro+rd*u; int j = 1-i;
    if(u>0.&&Q.z<0.&&Q.z>-1.57&&Q[j]>0.&&Q[j]<uSize[j]){ vec3 n = vec3(0.); n[i] = at>0.?1.:-1.; c = cut(Q,n); t = u; } }
  if(off<px) c = mix(c,face(P,-rd,px),aa(off,px));
  return vec4(c,t); }` };

/* The L1 data cache as a field of memory cells. A lit cell is tested, a dark one is a hole. uP.x: how many holes are closed. uQ.xy: where the far end fades. */
SCENES.cache = { images: [], glsl: `
const vec2 PITCH = vec2(1.,.56), HALF = vec2(.36,.165);
vec2 place(vec2 p,out vec2 id){                                       // cells stand in blocks of 16 by 8 with a street between them
  vec2 B = vec2(16.,8.), S = B*PITCH+vec2(1.5,.85), b = floor(p/S), q = p-b*S, c = floor(q/PITCH); id = b*B+c;
  if(c.x>=B.x||c.y>=B.y){ id = vec2(-1e5); return vec2(9.); } return q-(c+.5)*PITCH; }
float lit(vec2 id){ if(id.x<-9e4) return 0.;
  float hole = smoothstep(.63,.66,vn(id*vec2(.23,.31)+3.7))*step(h21(id+7.),.93)+step(.985,h21(id+7.)), when = .12+.86*h21(id*1.7+31.);
  return mix(1.,smoothstep(when-.02,when+.02,uP.x),min(hole,1.)); }
vec3 warm(vec2 id){ float r = h21(id*3.1+2.), b = h21(id+91.); return mix(vec3(1.,.40,.10),vec3(1.,.64,.28),r*r)*(.16+1.25*b*b*b+.30*vn(id*.11)); }
vec4 trace(vec3 ro,vec3 rd,float sp){
  if(rd.z>-1e-3) return vec4(0.,0.,0.,1e3);
  float t = -ro.z/rd.z; vec3 P = ro+rd*t, V = -rd; vec2 p = P.xy, id, q = place(p,id); float px = t*sp/max(.10,V.z), far = smoothstep(uQ.y,uQ.x,t);
  if(far<=0.) return vec4(0.,0.,0.,t);
  float d = rbox(q,HALF,.07), a = aa(d,px*1.2), L = lit(id), rim = exp(-pow((d+.035)/.028,2.));
  vec3 e = warm(id)*L*(.42+1.05*smoothstep(0.,.17,-d))*a, spill = vec3(1.,.5,.2)*.3;
  if(px<.5){ spill = vec3(0.); for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 o2 = vec2(i,j)*PITCH, i2, q2 = place(p+o2,i2); if(i2.x>-9e4) spill += warm(i2)*lit(i2)*exp(-max(rbox(q2-o2,HALF,.07),0.)*9.); } }
  vec2 gd = vec2(rbox(q+vec2(.01,0.),HALF,.07)-rbox(q-vec2(.01,0.),HALF,.07),rbox(q+vec2(0.,.01),HALF,.07)-rbox(q-vec2(0.,.01),HALF,.07))/.02;
  vec3 N = normalize(vec3(gd*smoothstep(.05,0.,abs(d+.01))*clamp(.06/px,0.,1.)*.8-(vec2(vn(p*9.),vn(p*9.+40.))-.5)*.03,1.)), R = reflect(rd,N); float nv = max(dot(N,V),.04);
  float s1 = softbox(P,R,uLamp,uLampS,uLampA,vec2(.10)), s2 = softbox(P,R,uLamp,uLampS*1.7,uLampA,vec2(.42));
  vec3 body = mix(vec3(.30,.36,.46)*(.05+.22*vn(p*vec2(40.,2.))*clamp(.03/px,0.,1.)),vec3(.035,.077,.147),a);
  vec3 c = body*(s2*uLampI*.55+uAmb)+fres(vec3(.06),nv)*mix(vec3(.55,.75,1.),vec3(.7,.85,1.),a)*s1*uLampI*uLampC*.5;
  c += vec3(.20,.42,.95)*rim*(1.-L)*.09*a+spill*.045*(1.-a*.7)*(.4+.6*nv)+e;          // an open hole keeps a faint cold rim
  return vec4(c*far,t); }` };

/* An image with 103 bands as a block: the front is the image, the sides are its bands. uP.x: how far it has been sharpened, from left to right. */
SCENES.bands = { images: ['dusk.webp'], glsl: `
const vec3 HB = vec3(1.,1.06,1.); const float N0 = 30.;                // half size: width, depth (the bands), height. N0: coarse pixels across
vec3 lin(vec3 c){ return pow(c,vec3(2.2)); }
vec3 view(vec2 u,float l){ return lin(textureLod(uA,vec2(u.x,1.-u.y),l).rgb); }
float band(vec3 c,float x){ x *= 3.6; float ir = clamp(1.5*c.g-.3*c.r+.1*c.b+.05,0.,1.); return x<1.?mix(c.b,c.g,x):x<2.?mix(c.g,c.r,x-1.):x<2.7?mix(c.r,ir,smoothstep(2.,2.7,x)):ir*(1.-.22*sin((x-2.7)*7.)*smoothstep(2.7,3.,x)); }
float line(){ return uP.x*1.16-.08; }
vec3 front(vec2 u,float px){ vec2 q = (floor(u*N0)+.5)/N0, g = abs(fract(u*N0)-.5); float s = line(), d = abs(u.x-s);
  vec3 lo = view(q,5.1)*(.84+.16*smoothstep(.5,.5-max(px*N0*1.2,.05),max(g.x,g.y))), c = mix(lo,view(u,max(0.,log2(px*1024.)-.5)),smoothstep(s+.004,s-.004,u.x));
  if(s>0.&&s<1.) c += vec3(1.,.86,.62)*(exp(-d*260.)*1.5+exp(-d*34.)*.16); return c; }
vec3 side(vec3 P,vec3 n,float px){ float k = (P.y+HB.y)/(2.*HB.y)*103., w = px*103./(2.*HB.y), f = fract(k), b = (floor(k)+.5)/103.; bool lr = n.x!=0.;
  vec2 u = lr?vec2(P.x>0.?.997:.003,P.z/HB.z*.5+.5):vec2(P.x/HB.x*.5+.5,P.z>0.?.997:.003), q = (floor(u*N0)+.5)/N0; float s = line(), sharp = lr?step(u.x,s):smoothstep(s+.004,s-.004,u.x);
  float v2 = pow(band(mix(view(q,5.1),view(u,max(1.,log2(px*512.))),sharp),b),.62)*1.25+.05*vn(vec2(b*40.,(lr?u.y:u.x)*26.));
  vec3 h = max(mix(spec(clamp(.03+b*1.02,0.,1.)),vec3(1.,.20,.10),smoothstep(.72,.95,b)),vec3(.02)); h = mix(vec3(dot(h,vec3(.33))),h,.80);
  return h*(.02+v2)*.62*mix(1.,mix(.10,1.,smoothstep(0.,.16+w,min(f,1.-f))),clamp(1.4-w*1.1,0.,1.)); }
bool box(vec3 ro,vec3 rd,out float t,out vec3 n){ vec3 m = 1./rd, k = abs(m)*HB, a = -m*ro-k, b = -m*ro+k; float tn = max(max(a.x,a.y),a.z), tf = min(min(b.x,b.y),b.z); t = tn; n = -sign(rd)*step(a.yzx,a.xyz)*step(a.zxy,a.xyz); return tn<tf&&tf>0.; }
vec3 solid(vec3 ro,vec3 rd,float sp,out float t){ vec3 n; if(!box(ro,rd,t,n)){ t = 1e4; return vec3(0.); }
  vec3 P = ro+rd*t, R = reflect(rd,n), L = normalize(uLamp-P); float nv = max(-dot(n,rd),.02), px = t*sp/max(nv,.12), s = clamp(dot(R,L),0.,1.);
  vec3 c = n.y<-.5?front(P.xz/HB.xz*.5+.5,px*.5)*.95:side(P,n,px);
  c = c*(.30+1.05*uLampI*(.35+.65*max(dot(n,L),0.)))+uLampC*fres(vec3(.04),nv)*(pow(s,70.)*3.+pow(s,9.)*.35)*uLampI;                    // a skin of glass
  vec3 e = HB-abs(P); return c+vec3(1.,.93,.84)*exp(-pow(min(max(e.x,e.y),min(max(e.y,e.z),max(e.x,e.z)))/(.004+px*.6),2.))*.09*uLampI; }
vec4 trace(vec3 ro,vec3 rd,float sp){ float t; vec3 c = solid(ro,rd,sp,t);
  if(t>1e3&&rd.z<-1e-4){ float tf = (-HB.z-.02-ro.z)/rd.z, t2; vec3 P = ro+rd*tf, r = normalize(vec3(rd.xy+(vec2(vn(P.xy*5.),vn(P.xy*5.+9.))-.5)*.014,-rd.z)), k = solid(P+vec3(0.,0.,1e-3),r,sp*5.,t2);
    t = tf; if(t2<1e3){ c = k*(.05+.95*pow(1.+rd.z,4.))*.75*exp(-t2*.55); t = tf+t2*.6; } c += vec3(.9,.5,.3)*.010*exp(-length(max(abs(P.xy)-HB.xy,0.))*2.2); }
  return vec4(c,min(t,40.)); }` };

/* The processor: five panes of glass for the five stages, a smaller one for the branch predictor where two ways join. A light is one instruction.
   uP.x: the clock; at a whole number every instruction rests in its stage. Texture: the engraved words. */
SCENES.stages = { images: ['words.webp'], glsl: `
const float DX = 2.15, HZ = .80, XP = -2.15;                           // between two panes, height of the light, place of the predictor
float ways(float x){ return 1.35*smoothstep(-2.3,-5.6,x); }            // how far apart the two ways are before they join
float took(float n){ return h11(n*7.1)<.60?1.:-1.; }                   // the way the predictor picked for instruction n
vec3 hue(float n){ float r = h11(n*3.7+1.3); return r<.34?vec3(1.,.52,.16):r<.67?vec3(1.,.76,.42):vec3(.42,.70,1.); }
vec3 light(vec3 ro,vec3 rd,float sp,float tmax){
  vec3 c = vec3(0.); float n0 = floor(uP.x), f = uP.x-n0, go = smoothstep(0.,.62,f), mv = smoothstep(0.,.2,f)*smoothstep(.62,.36,f), t = (HZ-ro.z)/rd.z; vec3 P = ro+rd*t; float next = took(n0+1.);
  if(t>0.&&t<tmax&&P.x>-9.&&P.x<4.75*DX) for(int i=0;i<2;i++){ float s = i==0?1.:-1., y = s*ways(P.x), m = (s*ways(P.x+.02)-y)/.02; vec3 e = normalize(vec3(1.,m,0.));   // the thread the light runs along
    float d = abs(P.y-y)/sqrt(1.+m*m)*abs(rd.z)/max(length(cross(rd,e)),1e-3), end = smoothstep(-9.,-6.,P.x)*smoothstep(4.75*DX,4.4*DX,P.x)*(P.x<-2.3&&s==next?3.2:1.);
    c += (vec3(.45,.6,1.)*.085*smoothstep(.024+t*sp*.5,.004,d)+vec3(.3,.45,1.)*.00006/(d*d+.0012))*end;
    for(int j=-3;j<6;j++){ float n = n0-float(j), x = (float(j)+go)*DX, back = x-P.x; if(back<0.||back>1.6||(x<-2.3&&took(n)!=s)||(x>=-2.3&&i==1)||(P.x<-2.3&&took(n)!=s)) continue;       // its tail while it moves
      c += hue(n)*exp(-back/(.05+.42*mv))*(smoothstep(.034+t*sp*.5,.012,d)*.8+.0004/(d*d+.0011))*smoothstep(4.95*DX,4.6*DX,x); } }
  for(int j=-3;j<6;j++){ float n = n0-float(j), x = (float(j)+go)*DX; if(x>4.95*DX) continue; vec3 a = vec3(x,took(n)*ways(x),HZ); float u = dot(a-ro,rd); if(u<0.||u>tmax) continue;
    float d = length(ro+rd*u-a), k = smoothstep(4.95*DX,4.6*DX,x)*smoothstep(-3.*DX,-2.2*DX,x); c += k*(mix(hue(n),vec3(1.,.96,.9),.6)*smoothstep(.060+u*sp*.5,.020,d)*2.6+hue(n)*.0034/(d*d+.004)*exp(-d*1.6)); }
  return c; }
float awake(int i,out vec3 h){ float n0 = floor(uP.x), f = uP.x-n0, a = n0-float(i); h = mix(hue(a),hue(a+1.),step(.3,f)); return max(1.-smoothstep(.02,.22,f),smoothstep(.34,.60,f)); }
vec3 view(vec3 ro,vec3 rd,float sp,float tmax,float low,out float dep){            // low: how soon a reflection fades with height
  vec3 c = light(ro,rd,sp,tmax)*exp(-low*HZ); dep = tmax; float best = 0.;
  for(int i=-1;i<5;i++){ bool pre = i<0; float X = pre?XP:float(i)*DX, t = (X-ro.x)/rd.x; if(t<=0.||t>=tmax) continue; vec3 P = ro+rd*t; vec2 S = pre?vec2(.80,.57):vec2(1.02,.74), q = P.yz-vec2(0.,HZ);
    float px = t*sp/max(abs(rd.x),.15), d = rbox(q-vec2(0.,pre?.10:0.),S,.075); if(d>.35) continue; float a = aa(d,px), dl = length(q), ring = exp(-pow((dl-.105)/(.007+px*.5),2.)), edge = exp(-pow(d/(.010+px*.6),2.));
    vec3 h; float A = pre?0.:awake(i,h); if(pre) h = vec3(1.,.72,.36); vec3 lc = pre?h:mix(vec3(.35,.55,1.),h,A*.85); if(pre) A = .30+.55*exp(-pow((fract(uP.x)-.10)/.12,2.));
    vec2 u = pre?vec2((.74-P.y)/1.40,(HZ+.665-P.z)/.298):vec2((.90-P.y)/1.72,(HZ+.66-P.z)/.366); float word = 0.;
    if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<(pre?2.:1.)) word = textureLod(uA,vec2(u.x,(u.y+(pre?5.:float(i)))/7.),max(0.,log2(px*640.)-.6)).r;
    vec3 e = lc*(edge*(.34+1.5*A)+exp(d*16.)*a*(.030+.16*A)+ring*(.10+1.1*A))+mix(vec3(.55,.68,1.),vec3(1.,.93,.84),A)*word*(.42+.92*A)+h*A*a*(.022/(dl*dl+.035)*exp(-dl*1.2)+.018);
    vec3 R = reflect(rd,vec3(sign(ro.x-X),0.,0.)); e += vec3(.6,.75,1.)*pow(max(dot(R,vec3(-.538,-.440,.685)),0.),18.)*a*.05;
    e *= exp(-low*P.z); float lum = dot(e,vec3(.4)); if(lum>best){ best = lum; dep = t; } c = c*(1.-.10*a)+e; }
  return c; }
vec4 trace(vec3 ro,vec3 rd,float sp){
  float tf = rd.z<-1e-4?-ro.z/rd.z:1e4, dep; vec3 c = view(ro,rd,sp,tf,0.,dep);
  if(tf<60.){ vec3 P = ro+rd*tf; float t2; vec3 k = view(P+vec3(0.,0.,1e-3),vec3(rd.xy,-rd.z),sp*2.5,1e4,.95,t2);        // black glass below
    c += k*(.05+.95*pow(1.+rd.z,4.2))*.85*exp(-tf*.035); if(dep>=tf) dep = tf+min(t2,3.)*.7; }
  return vec4(c,min(dep,60.)); }` };

/* Radar on black glass. uP.x: angle of the sweep. uP.yzw and uQ.x: how strongly each of the four finds shows. Texture: the engraved words. */
SCENES.radar = { images: ['finds.webp'], glsl: `
float ln(float d,float w,float px){ return exp(-pow(d/(w+px*.55),2.))*w/(w+px*.55); }
vec2 find(int i){ return i==0?vec2(-1.55,2.45):i==1?vec2(1.45,1.85):i==2?vec2(-2.55,-.55):vec2(.45,-1.75); }
float mark(int i,vec2 q){ float d = 0.;
  if(i==0) for(int k=0;k<4;k++){ float e = length(q-vec2(k%2==0?-1.:1.,k<2?-1.:1.)*.105); d += exp(-e*e/.0022)*1.1+exp(-pow((e-.058)/.010,2.))*.55; }      // four rotors
  else if(i==1){ float w = abs(q.x), y = q.y-.42*w+.9*w*w; d = exp(-y*y/.0010)*smoothstep(.24,.16,w)*1.3+exp(-dot(q,q)/.0016); }                          // two wings
  else if(i==2) d = smoothstep(.074,.046,length(q-vec2(0.,.145)))*1.2+smoothstep(1.12,.88,length((q-vec2(0.,-.135))/vec2(.118,.165)))*smoothstep(-.150,-.120,q.y)*1.1;    // head and shoulders
  else { float k = max(abs(q.x)*.9+q.y*.55,-q.y); d = exp(-pow((k-.085)/.012,2.))*1.2+exp(-dot(q,q)/.0012)*1.6; }                                        // a corner
  return d; }
vec4 trace(vec3 ro,vec3 rd,float sp){
  if(rd.z>-1e-3) return vec4(0.,0.,0.,1e3); float t = -ro.z/rd.z; vec3 P = ro+rd*t, V = -rd; vec2 p = P.xy; float px = t*sp/max(.14,V.z), r = length(p); if(r>6.2) return vec4(0.,0.,0.,t);
  float a = atan(p.y,p.x), in5 = smoothstep(5.06,5.,r), da = mod(uP.x-a,2.*PI), e = da>PI?da-2.*PI:da, edge = smoothstep(-1.1,1.1,e*r/px), tail = mix(exp(-da*.95),exp(-max(e,0.)*.95),edge), beam = exp(-abs(e)*30.)*edge, dg = degrees(a), rings = 0., hush = 0.; vec3 ice = vec3(.34,.84,1.), gold = vec3(1.,.70,.34);
  for(int i=0;i<4;i++){ float h = i==0?.284:i==1?.18:i==2?.357:.76; hush = max(hush,.92*smoothstep(.13,0.,rbox(p-find(i)-vec2(.365+h,0.),vec2(h+.04,.17),.08))); }   // no line runs through a word
  for(int i=1;i<=5;i++) rings += ln(r-float(i),.0055,px)*(i==5?1.6:.8);
  float tk = abs(fract(dg/5.+.5)-.5)*5./57.2958*r, tk2 = abs(fract(dg/30.+.5)-.5)*30./57.2958*r, ticks = ln(tk,.004,px)*smoothstep(4.86,4.88,r)*in5+ln(tk2,.005,px)*smoothstep(4.72,4.74,r)*in5;
  vec2 gc = floor(p*17.), gf = fract(p*17.)-.5-(vec2(h21(gc+11.),h21(gc+29.))-.5)*.5; float sz = h21(gc+3.), speck = smoothstep(.10+.26*sz*sz,0.,length(gf))*step(.35,sz), clutter = in5*pow(fbm(p*2.2+3.),2.6)*smoothstep(3.9,.3,r)*speck*3.4;
  vec3 c = ice*((rings*.34+ticks*.7+(ln(p.x,.003,px)+ln(p.y,.003,px))*in5*.13)*in5*(.45+2.2*tail)*(1.-hush)+in5*(tail*.085*(.35+.65*r/5.)+beam*.75)*smoothstep(0.,.5,r)+clutter*(1.-hush)*(tail*.55+.02)+exp(-pow(r/.06,2.))*1.6);
  for(int i=0;i<4;i++){ vec2 q = p-find(i); float I = i==0?uP.y:i==1?uP.z:i==2?uP.w:uQ.x, pr = length(q);
    c += gold*(mark(i,q)*2.+exp(-dot(q,q)/.09)*.20)*(.12+I)+gold*exp(-pow((pr-(1.-clamp(I,0.,1.))*.9-.22)/.012,2.))*.25*clamp(I,0.,1.)*(1.-hush);
    vec2 w = (q-vec2(.34,-.27))/vec2(2.35,.52); if(w.x>0.&&w.x<1.&&w.y>0.&&w.y<1.) c += mix(gold,vec3(1.,.93,.85),.7)*textureLod(uA,vec2(w.x,(1.-w.y+float(i))/4.),max(0.,log2(px*430.)-.6)).r*(.42+.75*I); }
  vec3 N = normalize(vec3((vec2(vn(p*3.),vn(p*3.+5.))-.5)*.006,1.)), R = reflect(rd,N); float nv = max(dot(N,V),.03);
  c += fres(vec3(.045),nv)*softbox(P,R,uLamp,uLampS,uLampA,vec2(.05))*uLampI*uLampC*smoothstep(5.6,5.55,r)+vec3(.5,.7,.9)*ln(r-5.56,.012,px)*.10;
  return vec4(c,t); }` };

/* The comparator: its two outputs fall together, then one rises and the other drops. Many runs, drawn as light. uP.x: how far it is drawn, uP.y: where the near end fades. */
SCENES.latch = { images: [], glsl: `
vec4 trace(vec3 ro,vec3 rd,float sp){
  vec3 c = vec3(0.); float best = 0., dep = 30.;
  for(int m=0;m<2;m++){ vec3 o2 = ro, d2 = rd; float w0 = 1., tf = 0.;
    if(m==1){ if(rd.z>-1e-4) break; tf = -ro.z/rd.z; o2 = ro+rd*tf; d2 = normalize(vec3(rd.xy+(vec2(vn(o2.xy*3.),vn(o2.xy*3.+7.))-.5)*.012,-rd.z)); w0 = (.04+.96*pow(1.+rd.z,4.))*.8*exp(-tf*.02); }     // black glass below
    for(int i=0;i<26;i++){ float r1 = h11(float(i)*1.7+.3), r2 = h11(float(i)*2.9+4.), y = (float(i)/25.-.5)*2.6, t = (y-o2.y)/d2.y; if(t<=0.) continue; vec3 P = o2+d2*t; float x = P.x; if(x<-9.||x>uP.x+.4) continue;
      float px = t*sp*(m==1?3.:1.)/max(abs(d2.y),.12), w = .0062+px*.55, g = .0062/w, wide = (r2-.5)*.07, ti = 1.55+.95*r1;
      float f = smoothstep(-1.1,.7,x), L = 1./(1.+exp(-(x-ti)*4.6)), f2 = smoothstep(-1.1,.7,x+.02), L2 = 1./(1.+exp(-(x+.02-ti)*4.6)), cm = 1.9-1.02*f, k = wide*(1.-L*.6);
      float sa = (L2-L-1.02*(f2-f))/.02, sb = (-.8*(L2-L)-1.02*(f2-f))/.02, da = abs(P.z-cm-L-k)/sqrt(1.+sa*sa), db = abs(P.z-cm+.8*L+k)/sqrt(1.+sb*sb);
      vec3 ca = mix(vec3(1.,.84,.62),vec3(1.,.50,.14),smoothstep(.02,.8,L)), cb = mix(vec3(1.,.84,.62),vec3(.20,.50,1.),smoothstep(.02,.8,L));
      float see = smoothstep(uP.x,uP.x-.25,x)*smoothstep(-9.,-6.,x)*smoothstep(uP.y,uP.y-3.,x)*(.22+.95*r2*r2)*(1.+3.*exp(-pow((x-uP.x)/.35,2.)))*.60*mix(.42,1.,smoothstep(.4,2.6,x));
      vec3 e = (ca*(exp(-da*da/(w*w))*g+.00007/(da*da+.0012)*exp(-da*3.))+cb*(exp(-db*db/(w*w))*g+.00007/(db*db+.0012)*exp(-db*3.)))*see;
      c += e*w0; float lum = dot(e,vec3(.4)); if(m==0&&lum>best){ best = lum; dep = t; } if(m==1&&best<.004&&lum>.004) dep = tf+t; } }
  return vec4(c,dep); }` };

/* A spin turning on its sphere of states, over black glass. uP.x: how far it has turned. uP.y: the sphere turns with the pointer. */
SCENES.spin = { images: [], glsl: `
vec3 globe(vec3 ro,vec3 rd,float sp,out float dep){ const vec3 C = vec3(0.,0.,1.12); const float K = 7.2; float a,b; dep = 1e3; if(!ball(ro,rd,C,1.,a,b)) return vec3(0.);
  vec3 c = vec3(0.); dep = a; float end = uP.x*2.62+.12;
  for(int s=0;s<2;s++){ float t = s==0?b:a; if(t<0.) continue; vec3 P = ro+rd*t-C; float nv = abs(dot(P,rd)), px = t*sp/max(nv,.10), la = acos(clamp(P.z,-1.,1.)), lo = atan(P.y,P.x)+uP.y, st = max(sin(la),.02), k = s==0?.32:1., g = 0.;
    for(int i=0;i<2;i++){ float w = i==0?.0022:.0038, h = i==0?PI/12.:PI/2., d1 = abs(mod(lo+h*.5,h)-h*.5)*st+(i==0?smoothstep(.30,.24,st)*.05:0.), d2 = abs(mod(la+h*.5,h)-h*.5); g += (exp(-pow(d1/(w+px*.5),2.))+exp(-pow(d2/(w+px*.5),2.)))*w/(w+px*.5)*(i==0?.30:.55); }
    float d = abs(mod(K*la-lo+PI,2.*PI)-PI)*st/sqrt(1.+K*K*st*st), on = smoothstep(end+.012,end-.012,la)*smoothstep(0.,.10,la), head = exp(-(end-la)*1.5);
    c += vec3(.42,.64,1.)*g*.60*k+mix(vec3(1.,.46,.12),vec3(1.,.80,.50),head)*(exp(-pow(d/(.0085+px*.5),2.))*2.4+.00030/(d*d+.0009))*on*(.22+1.3*head)*k;
    if(s==1) c += vec3(.35,.55,1.)*pow(1.-nv,3.6)*.55; }
  vec3 H = vec3(sin(end)*cos(K*end-uP.y),sin(end)*sin(K*end-uP.y),cos(end)); float u,q,d = seg(ro,rd,C,C+H,u,q), hd = length(ro+rd*max(dot(C+H-ro,rd),0.)-C-H), cd = length(ro+rd*dot(C-ro,rd)-C);
  return c+vec3(1.,.82,.58)*(smoothstep(.013,.006,d)*.9*(.25+.75*q)+.00016/(d*d+.0009)*q)+vec3(1.,.90,.74)*smoothstep(.040,.018,hd)*3.+vec3(1.,.60,.24)*.0022/(hd*hd+.003)+vec3(.7,.8,1.)*smoothstep(.020,.008,cd)*.7; }
vec4 trace(vec3 ro,vec3 rd,float sp){ float t,t2; vec3 c = globe(ro,rd,sp,t); if(rd.z<-1e-4){ float tf = -ro.z/rd.z; if(tf<t){ vec3 P = ro+rd*tf, r = normalize(vec3(rd.xy+(vec2(vn(P.xy*6.),vn(P.xy*6.+9.))-.5)*.016,-rd.z));
    c = globe(P,r,sp*5.,t2)*(.06+.94*pow(1.+rd.z,4.))*.9*exp(-min(t2,9.)*.12)+vec3(1.,.6,.3)*.012*exp(-dot(P.xy,P.xy)*2.2); t = tf+min(t2,3.)*.6; } } return vec4(c,min(t,30.)); }` };

/* One layer of MoS2: molybdenum (blue) between sulfur (gold), and light falling on it. */
SCENES.mos2 = { images: [], glsl: `
const float A3 = 1.7320508, ZS = .495, RS = .275, RM = .215;
vec4 trace(vec3 ro,vec3 rd,float sp){
  if(rd.z>-1e-3) return vec4(0.,0.,0.,40.); float ta = (ZS+RS-ro.z)/rd.z, tb = (-ZS-RS-ro.z)/rd.z, best = 1e3; vec3 N = vec3(0.,0.,1.); int kind = 0;
  for(int i=0;i<26;i++){ vec2 p = (ro+rd*mix(ta,tb,(float(i)+.5)/26.)).xy, g = vec2(p.x-p.y/A3,p.y*2./A3), base = floor(g+.5);
    for(int j=0;j<3;j++){ vec2 s = j==0?vec2(0.):vec2(1./3.), u = floor(g-s+.5)+s; vec3 C = vec3(u.x+u.y*.5,u.y*A3*.5,j==0?0.:j==1?ZS:-ZS); float r = j==0?RM:RS,a0,a1; if(ball(ro,rd,C,r,a0,a1)&&a0<best){ best = a0; N = (ro+rd*a0-C)/r; kind = j==0?1:2; } }
    vec2 cm = vec2(base.x+base.y*.5,base.y*A3*.5); for(int j=0;j<6;j++){ vec2 u = j%3==0?vec2(1./3.):j%3==1?vec2(-2./3.,1./3.):vec2(1./3.,-2./3.); vec3 a = vec3(cm,0.), e = vec3(cm+vec2(u.x+u.y*.5,u.y*A3*.5),j<3?ZS:-ZS); float uu,q,d = seg(ro,rd,a,e,uu,q);
      if(d<.052){ float t = uu-sqrt(.002704-d*d); if(t<best){ best = t; N = normalize(ro+rd*t-a-(e-a)*q); kind = 3; } } } }
  if(kind==0){ vec2 g = (ro+rd*ta).xy-uLamp.xy; return vec4(vec3(.006,.010,.020)*exp(-dot(g,g)*.05),ta); }
  vec3 P = ro+rd*best, V = -rd, R = reflect(rd,N), L = normalize(uLamp-P), b = kind==1?vec3(.16,.30,.62):kind==2?vec3(1.,.50,.13):vec3(.30,.34,.42); float nv = max(dot(N,V),.03), s = max(dot(R,L),0.);
  float pool = 1./(1.+pow(length(P.xy-uLamp.xy)/uLampS.x,4.)), nl = max(dot(N,L)*.85+.15,0.), ao = smoothstep(-.8,.6,P.z)*.75+.25, sh = kind>1&&P.z<0.?.30:1.;
  vec3 c = b*(nl*nl*pool*uLampI*.62*sh+uAmb)*ao+mix(vec3(1.),b,.35)*(pow(s,140.)*(kind==3?.9:6.)+pow(s,14.)*.32)*pool*uLampI*sh+b*pow(1.-nv,3.)*.55*(pool*uLampI*.4+.03)*ao+uRim*pow(1.-nv,3.)*ao;
  return vec4(c*smoothstep(30.,8.,best),best); }` };
