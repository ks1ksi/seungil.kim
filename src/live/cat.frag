#version 300 es
// Cheese, live. The same model as tools/toon/model.html, with one addition:
// a ray first tests a ball around each part and then only measures the parts
// whose ball it passes through. tests/live.cjs compares the two pictures.
precision highp float;precision highp int;precision highp sampler2D;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
uniform vec2 R;uniform vec3 ro,ta;uniform float fov,dotS,day;uniform vec3 hip,chest,L[12],T[6],S[6],S2[6],HP,NK,NA,sun,rim;uniform mat3 HM;
uniform vec4 B[10];
uniform float eyeL,eyeR,mouth,tongue;uniform int outfit;
// Three rounds. 0: one thick ray per tile finds where the cat can begin.
// 1: half the size. 2: full size, where flat areas are copied from round 1 and
// only lines, patterns and edges are measured again.
uniform sampler2D C,D,E;uniform float tile;uniform int stage;
int on;
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/b;}
float cap(vec3 p,vec3 a,vec3 b,float ra,float rb){vec3 q=p-a,d=b-a;float h=clamp(dot(q,d)/dot(d,d),0.,1.);return length(q-d*h)-mix(ra,rb,h);}
float sm(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float rib(vec3 p,vec3 a,vec3 b,vec3 w,float wa,float wb){vec3 q=p-a,d=b-a;if(day>.5)w=normalize(w-d*dot(w,d)/dot(d,d));float h=clamp(dot(q,d)/dot(d,d),0.,1.);q-=d*h;float u=dot(q,w);float r=sqrt(max(dot(q,q)-u*u,0.));return length(max(vec2(abs(u)-mix(wa,wb,h),r-.012),0.))-.022;}
vec2 mn(vec2 a,vec2 b){return a.x<b.x?a:b;}
// Bits: 0-3 legs, 4 and 5 tail, 6 head, 7 knot, 8 scarf ends, 9 body.
vec2 map(vec3 p){
 float d=1e3;
 if((on&512)!=0){d=cap(p,hip,chest,.35,.36);d=sm(d,ell(p-mix(hip,chest,.45)+vec3(0,.05,0),vec3(.5,.33,.33)),.1);}
 for(int i=0;i<4;i++)if((on&(1<<i))!=0){float r=i<2?.2:.145;d=sm(d,cap(p,L[i*3],L[i*3+1],r,.125),.13);d=sm(d,cap(p,L[i*3+1],L[i*3+2],.12,.105),.05);
  d=sm(d,ell(p-L[i*3+2]-vec3(.05,0,0),vec3(.175,.125,.15)),.05);}
 if((on&16)!=0)for(int i=0;i<3;i++)d=sm(d,cap(p,T[i],T[i+1],.105+.012*float(i),.117+.012*float(i)),i==0?.12:.03+.07*day);
 if((on&32)!=0)for(int i=3;i<5;i++)d=sm(d,cap(p,T[i],T[i+1],.105+.012*float(i),.117+.012*float(i)),.03+.07*day);
 vec2 res=vec2(d,1.);
 if((on&64)!=0){vec3 h=HM*(p-HP);float bd=length(h)-1.05;
 if(bd>.25)res=mn(res,vec2(bd,2.));else{
  float k=ell(h-vec3(0,.02,0),vec3(.53,.50,.615));k=sm(k,ell(h-vec3(.08,-.15,0),vec3(.47,.335,.655)),.12);
  vec3 q=vec3(h.xy,abs(h.z));
  if(h.x>.1&&h.y<.2){k=sm(k,ell(q-vec3(.45,-.175,.085),vec3(.13,.095,.125)),.06);k=sm(k,ell(h-vec3(.4,-.26,0),vec3(.12,.075,.12)),.06);}
  if(h.y>-.02){vec3 e=q-vec3(-.02,.33,.36);e.x*=1.9;k=sm(k,cap(e,vec3(0),vec3(-.03,.33,.105),.225,.04)*.6,.07);}
  k=sm(k,cap(q,vec3(.05,-.2,.56),vec3(-.05,-.27,.74),.09,.012),.07);
  res=mn(res,vec2(k,2.));
  res=mn(res,vec2(ell(h-vec3(.585,-.115,0),vec3(.045,.036,.056)),3.));
  for(int i=0;i<2;i++){float y=-.14-.075*float(i);res=mn(res,vec2(cap(q,vec3(.43,y,.26),vec3(.36,y-.02-.05*float(i)+.05,.93-.05*float(i)),.009,.004),5.));}
 }}
 if((on&128)!=0){vec3 n=p-NK;float ax=dot(n,NA);float rr=length(n-NA*ax);
  res=mn(res,vec2(length(vec2(max(abs(rr-.335)-.03,0.),max(abs(ax)-.075,0.)))-.065,4.));}
 if((on&256)!=0){vec3 w=abs(normalize(S[5]-S[0]).y)>.8?vec3(.90,0,-.436):normalize(vec3(.12,.86,.5));res=mn(res,vec2(length(p-S[0])-.12,4.));
 for(int i=0;i<5;i++){res=mn(res,vec2(rib(p,S[i],S[i+1],w,.085+.012*float(i),.097+.012*float(i)),4.));res=mn(res,vec2(rib(p,S2[i],S2[i+1],w,.075+.01*float(i),.085+.01*float(i)),4.));}}
 return res;}
vec3 nor(vec3 p){vec2 e=vec2(.0012,-.0012);return normalize(e.xyy*map(p+e.xyy).x+e.yyx*map(p+e.yyx).x+e.yxy*map(p+e.yxy).x+e.xxx*map(p+e.xxx).x);}
// Which balls does this ray pass, and between which distances?
vec2 aim(vec3 a,vec3 d,float thick){on=0;vec2 r=vec2(1e3,0);for(int i=0;i<10;i++){vec3 c=B[i].xyz-a;float b=dot(c,d),w=B[i].w+thick*b,h=w*w-dot(c,c)+b*b;if(h>0.){h=sqrt(h);if(b+h>0.){on|=1<<i;r=vec2(min(r.x,b-h),max(r.y,b+h));}}}return r;}
const vec3 INK=vec3(.13,.07,.2),OR=vec3(1.,.63,.2),DK=vec3(.93,.40,.13),WH=vec3(1.,.965,.90),PK=vec3(1.,.55,.60);
float band(float x,float w){return smoothstep(w+.02,w,abs(x));}
void eye(inout vec3 c,vec2 e,float sd,float m,inout float flat_){ // e: x outward-signed screen z, y up
 vec2 q=e;q.x-=sd*.262;q.y-=.035;
 if(m<.5){// open
  vec2 u=q/vec2(.128,.172);float r=length(u);
  if(r<1.13){c=INK;flat_=1.;}
  if(r<.9){float g=smoothstep(.75,-.9,u.y);c=mix(vec3(.23,.09,.2),vec3(.98,.55,.16),g*g);c=mix(c,vec3(1.,.86,.42),smoothstep(.36,.3,length((u-vec2(0,-.62))/vec2(1.25,.75))));
   if(length((u-vec2(0,.02))/vec2(.5,.56))<1.)c=vec3(.12,.05,.14);
   if(length((u-vec2(-.30,.42))/vec2(1.,1.))<.31)c=vec3(1);if(length(u-vec2(.36,-.36))<.15)c=vec3(1);}
  // lash
  if(r>=.9&&r<1.28&&u.y>.35&&u.x*sd>.35){c=INK;flat_=1.;}
 }else if(m<1.5){float y=q.y+.02-(.075-q.x*q.x*6.);if(abs(q.x)<.135&&abs(y)<.024){c=INK;flat_=1.;}}
 else if(m>2.5){// startled: a small pupil in a wide eye
  vec2 u=q/vec2(.136,.178);float r=length(u);
  if(r<1.13){c=INK;flat_=1.;}
  if(r<.9)c=mix(vec3(1.,.93,.55),vec3(1.,.72,.2),smoothstep(.1,.8,u.y+.5));
  if(length((u-vec2(0,.04))/vec2(.30,.36))<1.)c=vec3(.12,.05,.14);if(length(u-vec2(-.13,.2))<.13)c=vec3(1);
 }
 else{float y=q.y+.0+(.05-q.x*q.x*4.);if(abs(q.x)<.13&&abs(y)<.024){c=INK;flat_=1.;}}
}
vec3 alb(vec3 p,float id,vec3 n,inout float fl){
  if(id<1.5){vec3 c=OR;vec3 ax=normalize(chest-hip);float u=dot(p-hip,ax);float up=p.y-mix(hip.y,chest.y,clamp(u/length(chest-hip),0.,1.));
   // back bands
   float s=0.;for(int i=0;i<4;i++){float x=u-(-.12+.24*float(i));s=max(s,step(abs(x+.05*sin(up*9.)),.062*smoothstep(-.02,.34,up)));}c=mix(c,DK,s);
   if(up<-.17&&u>-.12)c=WH;if(u>length(chest-hip)+.12&&up<.12)c=WH;
   for(int i=0;i<4;i++){vec3 a=L[i*3+1],b=L[i*3+2];float d2=cap(p,a,b,.13,.13);float d1=cap(p,L[i*3],a,.2,.14);float dp=length(p-b);
     float h=dot(p-a,b-a)/dot(b-a,b-a);if(d2<.02||dp<.22){if(h>.42||dp<.2||(day>.5&&i>1))c=WH;else c=OR;}
     else if(d1<.03){float g=dot(p-L[i*3],a-L[i*3])/dot(a-L[i*3],a-L[i*3]);if(day>.5&&i>1)c=WH;if(i<2&&abs(g-.75)<.11&&n.z*n.z>.1)c=DK;}
     if(dp<.22&&n.x>.3&&abs(abs(p.z-b.z)-.045)<.011&&p.y>b.y-.06){c=INK*1.8;}}
   float bt=1e3,tt=0.;for(int i=0;i<5;i++){vec3 q=p-T[i],d=T[i+1]-T[i];float h=clamp(dot(q,d)/dot(d,d),0.,1.);float e=length(q-d*h);if(e<bt){bt=e;tt=float(i)+h;}}
   if(bt<.18&&tt>.45){c=OR;float f=fract(tt*1.05);if(f<.36)c=DK;if(tt>4.3)c=WH;}
   return c;}
  if(id<2.5){vec3 h=HM*(p-HP);vec3 c=OR;float az=abs(h.z);
   // muzzle blaze
   float m=length((vec2(h.z,h.y)-vec2(0,-.27))/vec2(.40,.235));if(h.x>.1&&m<1.)c=WH;
   if(h.x>.2&&h.y<.2&&az<.075*smoothstep(.24,-.12,h.y)+.004)c=WH;
   if(h.y<-.33)c=WH;
   // forehead
   if(h.x>-.35&&h.y>.2){float t=h.y-.2;if(az<.042*smoothstep(.0,.12,t)&&h.y>.215)c=DK;if(abs(az-.15-.09*t)<.04*smoothstep(.03,.13,t))c=DK;}
   // cheek stripes
   for(int i=0;i<2;i++){float y=h.y+.03+.15*float(i)-(az-.5)*.25;if(az>.42&&h.x<.36&&h.x>-.3&&abs(y)<.034*smoothstep(.42,.56,az))c=DK;}
   // back of the head bands
   if(h.x<-.3&&abs(fract(h.y*4.)-.5)<.2)c=DK;
   // ears
   vec3 e=vec3(h.xy,az)-vec3(-.02,.33,.36);if(e.y>.05&&n.y<.85){vec3 nh=HM*n;vec2 k=vec2(e.z-.29*e.y,e.y);if(nh.x>.35&&k.y<.29&&abs(k.x)<.15*(1.-k.y/.32))c=PK;else if(e.y>.25)c=DK;}
   if(h.x>.05){// blush
    if(length((vec2(az,h.y)-vec2(.43,-.155))/vec2(.095,.05))<1.)c=mix(c,vec3(1.,.42,.42),.75);
    eye(c,vec2(h.z,h.y),1.,eyeR,fl);eye(c,vec2(h.z,h.y),-1.,eyeL,fl);
    vec2 q=vec2(az,h.y+.195);
    if(mouth>.05){vec2 w=vec2(h.z,h.y+.205);float mw=.15,mh=.17*mouth;float o=length(vec2(w.x/mw,(w.y)/mh));if(w.y<.012&&o<1.13){c=INK;fl=1.;}if(w.y<-.004&&o<.93){c=vec3(.62,.1,.2);if(length((w-vec2(0,-mh*.8))/vec2(mw*.72,mh*.5))<1.)c=vec3(1.,.47,.5);if(w.y>-.05&&abs(abs(w.x)-.085)<.022*(1.+w.y/.05))c=vec3(1);}}
    if(tongue>.05){vec2 w=vec2(h.z,h.y+.205);float o=length(vec2(w.x/.066,w.y/(.035+.115*tongue)));if(w.y<.0&&o<1.22){c=INK;fl=1.;}if(w.y<.0&&o<1.){c=vec3(1.,.47,.5);if(abs(w.x)<.007&&o<.7)c=vec3(.86,.3,.38);}}
    float arc=abs(length((q-vec2(.066,.03))/vec2(1.,.9))-.066);if(q.y<.03&&arc<.0125&&q.x<.13){c=INK;fl=1.;}
    if(q.x<.011&&q.y>-.0&&q.y<.07){c=INK;fl=1.;}
   }
   return c;}
  if(id<3.5)return vec3(1.,.43,.5);if(id<4.5){vec3 c=vec3(.93,.13,.24);float b=1e3,t=0.;for(int i=0;i<5;i++){vec3 q=p-S[i],d=S[i+1]-S[i];float h=clamp(dot(q,d)/dot(d,d),0.,1.);float e=length(q-d*h);if(e<b){b=e;t=float(i)+h;}q=p-S2[i];d=S2[i+1]-S2[i];h=clamp(dot(q,d)/dot(d,d),0.,1.);e=length(q-d*h);if(e<b){b=e;t=float(i)+h;}}
   if(outfit==0){vec3 g=abs(fract(p*4.2+.25)-.5);if(min(g.x,g.y)<.07)c=vec3(.68,.05,.2);if(b<.2&&t>4.05&&t<4.5)c=vec3(1.,.85,.35);}
   else{c=vec3(1.,.80,.20);vec3 k=p*4.4+.2;vec2 w=vec2(k.x+.5*floor(k.y),k.y);vec2 u=fract(w)-.5;float a=atan(u.y,u.x),l=length(u);if(l<.27+.09*cos(a*5.))c=vec3(1.,.98,.92);if(l<.11)c=vec3(1.,.45,.2);if(b<.2&&t>4.05&&t<4.5)c=vec3(.95,.3,.3);}
   return c;}
  fl=1.;return vec3(1.,.97,.92);}
void main(){vec2 at=stage==0?gl_FragCoord.xy*tile:stage==1?gl_FragCoord.xy*2.:gl_FragCoord.xy;
 // A tile whose thick ray missed cannot contribute any fine hits. The
 // half and full resolution pass address the same tile for each pixel.
 float depth=stage==0?0.:texelFetch(C,ivec2(at/tile),0).w;
 if(depth>50.){o0=vec4(0);o1=vec4(0,0,0,99);return;}
 if(stage==2){ivec2 q=ivec2(at*.5),z=textureSize(D,0)-1;vec4 c=texelFetch(D,q,0);vec4 e=vec4(0);
  for(int y=-1;y<2;y++)for(int x=-1;x<2;x++)e=max(e,abs(texelFetch(D,clamp(q+ivec2(x,y),ivec2(0),z),0)-c));
  if(max(max(e.x,e.y),max(e.z,e.w))<.012){o0=c;o1=c.a>0.?texelFetch(E,q,0):vec4(0,0,0,99);return;}}
 vec2 uv=(2.*at-R)/R.y;vec3 f=normalize(ta-ro),r=normalize(cross(f,vec3(0,1,0))),u=cross(r,f);vec3 rd=normalize(f+fov*(uv.x*r+uv.y*u));
 o0=vec4(0);o1=vec4(0,0,0,99);
 float mid=length(ta-ro),t=0.,id=0.;bool hit=false;
 if(stage==0){float thick=tile*1.5*fov/R.y;o1.w=99.;vec2 span=aim(ro,rd,thick);if(on==0)return;t=span.x;for(int i=0;i<60;i++){float d=map(ro+rd*t).x*.86-thick*t;if(d<.004)break;t+=d;if(t>span.y)return;}o1=vec4(0,0,0,t-mid-.02);return;}
 vec2 span=aim(ro,rd,0.);if(on==0)return;
 t=max(span.x,depth+mid);if(t>span.y)return;
 for(int i=0;i<90;i++){vec2 h=map(ro+rd*t);if(h.x<.0009*t){hit=true;id=h.y;break;}t+=h.x*.86;if(t>span.y)break;}
 if(!hit)return;
 vec3 p=ro+rd*t,n=nor(p);float fl=0.;vec3 c=alb(p,id,n,fl);
 float nl=dot(n,sun),li=nl+.12;
 // Paint on the face takes no shadow, and a side turned away already has one.
 if(fl<.5&&li>-.03){float sh=1.,s=.05;vec3 a=p+n*.02;float end=aim(a,sun,0.).y;if(on!=0)for(int i=0;i<22;i++){float h=map(a+sun*s).x;sh=min(sh,9.*h/s);s+=max(clamp(h,.03,.16),h-.085);if(sh<.09||s>1.8||s>end)break;}li=min(li,sh*.9-.12);}
 vec2 g=mat2(.7071,.7071,-.7071,.7071)*at/dotS;float dt=length(fract(g)-.5);
 float shade=smoothstep(-.03,.03,li);float ht=smoothstep(.0,.26,li);if(li>0.&&li<.26&&dt<.5*(1.-ht)*.92)shade=0.;
 vec3 dk=c*vec3(.72,.50,.70)+vec3(.02,.0,.07);if(fl>.5)shade=1.;
 vec3 o=mix(dk,c,shade);
 float fr=1.-max(dot(n,-rd),0.);if(fl<.5){if(fr>.62&&dot(n,normalize(vec3(-.75,.35,-.35)))>.15)o=mix(o,rim,.85);
 float sp=max(dot(n,normalize(sun-rd)),0.);if(id>2.5&&id<(day>.5?3.5:4.5)&&sp>.965)o=vec3(1);}
 // Depth is kept near zero, where a 16 bit number is finest.
 o0=vec4(o,fl>.5?.5:1.);o1=vec4(n,t-length(ta-ro));if(id>4.5&&id<5.5)o0.a=.45;}
