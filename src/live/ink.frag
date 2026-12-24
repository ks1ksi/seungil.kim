#version 300 es
// Ink where the depth jumps, the surface turns away or the cat ends.
precision highp float;precision highp sampler2D;uniform sampler2D A,B,C;uniform int tile;uniform float ink,halo;uniform vec3 oc;out vec4 o;
void main(){ivec2 p=ivec2(gl_FragCoord.xy);ivec2 z=textureSize(A,0)-1;vec4 a=texelFetch(A,p,0);
 if(a.a>0.){vec4 b=texelFetch(B,p,0);float e=0.;
  if(a.a<.4||a.a>.48)for(int i=0;i<12;i++){float t=float(i)*.5236;ivec2 q=clamp(p+ivec2(round(vec2(cos(t),sin(t))*ink)),ivec2(0),z);vec4 c=texelFetch(B,q,0);
   if(c.w>50.||c.w-b.w>.11||(dot(c.xyz,b.xyz)<.25&&c.w-b.w>0.&&a.a>.9)){e=1.;break;}}
  o=vec4(mix(a.rgb,vec3(.13,.07,.2),e),1);return;}
 o=vec4(0);if(halo<1.)return;
 // A halo can sample only these tiles. Reject empty neighbourhoods,
 // keeping every one of the original 96 edge samples near the silhouette.
 int pad=int(ceil(halo));
 ivec2 lo=max(p-pad,ivec2(0))/tile,hi=min(p+pad,z)/tile;
 bool nearCat=false;
 for(int y=lo.y;y<=hi.y&&!nearCat;y++)for(int x=lo.x;x<=hi.x;x++)
   if(texelFetch(C,ivec2(x,y),0).w<50.){nearCat=true;break;}
 if(!nearCat)return;
 for(int k=4;k>0;k--)for(int i=0;i<24;i++){float t=float(i)*.2618;ivec2 q=p+ivec2(round(vec2(cos(t),sin(t))*halo*float(k)/4.));if(q.x>=0&&q.y>=0&&q.x<=z.x&&q.y<=z.y&&texelFetch(A,q,0).a>.46){o=vec4(oc,1);return;}}
}
