#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uSurface;
uniform sampler2D uRings;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uRotation;
uniform float uIncline;
uniform float uRoll;
uniform float uSun;
#ifdef ORBIT_WORLD
const int uWorld = ORBIT_WORLD;
#else
// The offline artwork renderer uses a single program for all worlds and the moon.
uniform int uWorld;
#endif
uniform float uClock;

const float PI = 3.14159265359;
const float INNER=1.09, OUTER=2.45;
float sat(float a) {return clamp(a,0.0,1.0);}
float pow2(float a){return a*a;}
// sqrt(x * sqrt(x)) evaluates x^.75 without a general logarithm.
float diffuse(float x){ return sqrt(x*sqrt(x)); }
float bell(float a){return exp(-a*a);}
float hash(vec2 p) {
    vec3 f=fract(p.xyx*vec3(.1031,.11369,.13787));
    f+=dot(f,f.yzx+19.19);
    return fract((f.x+f.y)*f.z);
}
// Integrate a straight limb over a square pixel. Its projection along
// the normal is trapezoidal, triangular at 45 degrees. No MSAA needed.
float coverage(vec2 normal,float distancePx){
    float t=abs(distancePx);
    if(t>.708)return step(0.,distancePx);
    vec2 n=abs(normal);
    float a=max(n.x,n.y), b=min(n.x,n.y);
    float tail=max(0.,.5*(a+b)-t);
    float outer=tail*tail/max(.00001,2.*a*b);
    float fraction=t<.5*(a-b)?.5-t/a:outer;
    return distancePx>0.?1.-fraction:fraction;
}
vec3 belt(float r){
    if(uWorld==3)r=1.82+(r-1.82)*1.20;
    vec3 material=texture2D(uRings,vec2(clamp((r-1.)*.625,.0,1.),.5)).rgb;
    material.r*=smoothstep(INNER,1.18,r)*(1.-smoothstep(2.26,OUTER,r));
    return material;
}
void main(){
    vec2 p=(gl_FragCoord.xy-uCenter)/uRadius;
    float d2=dot(p,p);
    float d=sqrt(d2);
    float edge=1.0/uRadius;
    float co=cos(uRoll),si=sin(uRoll);
    vec2 pp=vec2(p.x*co+p.y*si,p.y*co-p.x*si);
    float c=cos(uIncline),s=sin(uIncline);
    vec3 axis=vec3(-si*c,co*c,s);
    bool hasRings=(uWorld==0||uWorld==3);
    bool isMoon=(uWorld==4);
    float rr=hasRings?length(vec2(pp.x,pp.y/s)):0.;
    // At grazing angles one screen pixel spans up to edge/s in ring space.
    // Leave a derivative quad around each band edge to stabilize mip selection.
    float margin=clamp(1.5*edge/s,.02,.4);
    bool inBelt=rr>=INNER-margin&&rr<OUTER+margin;
    if(!inBelt&&d>=1.53){gl_FragColor=vec4(0.);return;}
    vec2 dir=vec2(-cos(uSun),sin(uSun));
    float sunZ=uWorld==2?.04:(isMoon?-.34:-.15);
    vec3 sun=normalize(vec3(dir,sunZ));
    vec3 atmosphere=vec3(.22,.53,1.);
    vec3 airWhite=vec3(.81,.94,1.0);
    vec3 tint=vec3(.68,.82,1.);
    if(uWorld==1){
        atmosphere=vec3(.98,.29,.075);airWhite=vec3(1.0,.85,.62);tint=vec3(1.,.69,.48);
    }else if(uWorld==2){
        atmosphere=vec3(.08,.62,.84);airWhite=vec3(.82,.98,1.);tint=vec3(.42,.91,1.0);
    }else if(uWorld==3){
        atmosphere=vec3(.58,.29,.94);airWhite=vec3(1.,.86,.94);tint=vec3(.91,.62,1.);
    }
    float fall=dot(p/max(.0001,d),dir);
    float facing=sat(.47+.53*fall);
    facing*=facing*(.30+.70*facing);
    float fringe=1.-smoothstep(1.13,1.53,d);
    float distancePx=(1.-d)*uRadius;
    float disk=coverage(p,distancePx);
    float aura=0.;
    // Opaque surfaces hide the sky. Skip the outer halo there.
    if(disk<1.&&fringe>0.&&!isMoon){
        float outside=max(0.,d-1.);
        float wide=exp(-2.*outside), close=exp(-15.*outside);
        aura=(.43*exp(-95.*outside)+.34*close+.22*wide*wide+.097*wide)*facing;
        aura=(aura*1.01+.014*close*(1.+2.*outside))*fringe;
    }
    vec4 col=vec4(atmosphere*aura,aura*.65);
    // Keep each 2x2 derivative group intact at the antialiased edge. The
    // surface and the far ring both need neighboring UVs for mip selection.
    float guard=2.2*edge;
    if(d<1.+guard){
        float z=sqrt(max(0.,1.-d2));
        // A partially covered pixel sees some surface even when its centre
        // is outside. Integrate the square-root depth across that fraction.
        if(distancePx<.5)z=.666667*sqrt(2.*edge*max(0.,distancePx+.5));
        vec3 n=vec3(p,z);
        float latitude=asin(clamp(dot(n,axis),-.99999,.99999));
        float longitude=atan(pp.x,z*c-pp.y*s);
        vec2 uv=vec2(.5+uRotation+longitude/(2.*PI),.5-latitude/PI);
        // Frame the blue vortex and ocean cyclone on the day side.
        if(uWorld==0)uv.x-=.054;
        if(uWorld==2)uv.x+=.135;
        if(uWorld==3){
            uv.x+=.077;
            uv.y-=.047*sin((uv.y-.5)*2.*PI);
        }

#ifdef PERIODIC_LOD
        vec2 gx=dFdx(uv),gy=dFdy(uv);
        // A wrap at +/- pi is not a large footprint on the texture.
        gx.x-=floor(gx.x+.5);
        gy.x-=floor(gy.x+.5);
        vec3 surf=texture2DGradEXT(uSurface,uv,gx,gy).rgb;
#else
        vec3 a=texture2D(uSurface,uv).rgb;
        vec3 b=texture2D(uSurface,uv-vec2(step(0.,longitude),0.)).rgb;
        vec3 surf=mix(a,b,step(1.57,abs(longitude)));
#endif
        if(uWorld==2)surf=mix(vec3(.863,.976,.961),surf,smoothstep(.008,.035,min(uv.y,1.-uv.y)));
        if(uWorld==0)surf=max(vec3(0.),(surf-.5)*1.12+.5)*vec3(.94,1.02,1.04);
        if(uWorld==3){
            float pearl=smoothstep(.83,.98,surf.r);
            surf=mix(surf*vec3(.88,.88,1.04),surf*vec3(1.03,1.04,.89),pearl);
        }
        float ndl=dot(sun,n);
        float lum=dot(surf,vec3(.24,.59,.17));
        float incidence=max(0.,ndl+.02);
        float sha=smoothstep(-.17,.29,ndl);
        float sh=1.;
        // The same ring plane both occludes the planet and intercepts rays to the sun.
        if(hasRings){
            float slope=dot(sun,axis);
            float ray=-dot(n,axis)*sign(slope)/max(.012,abs(slope));
            float hitR=length(n+sun*max(0.,ray));
            vec3 occluder=belt(hitR);
            sh=1.-.68*occluder.r*smoothstep(0.,.05,ray)*smoothstep(.025,.20,abs(slope));
        }
        float rim4=pow2(pow2(1.-z));
        if(isMoon){
            float b1=texture2D(uSurface,uv+vec2(.002,0.)).r;
            float b2=texture2D(uSurface,uv+vec2(0.,.003)).r;
            float bump=(b1+b2-2.*surf.r)*1.75;
            float brightness=pow(incidence,.58)*(.32+.77*lum);
            vec3 rock=vec3(.90,.90,.89)*(max(.0,brightness+bump*sha*.92));
            rock+=vec3(.022,.04,.071)*(.5+lum)+vec3(.25,.41,.62)*rim4*.5;
            col=mix(vec4(0.),vec4(rock,1.),disk);
        }else{
            float nt=diffuse(max(0.,ndl))*(1.048-.048*max(0.,ndl));
            vec3 sunLit=surf*((uWorld==2?.90:1.01)*nt+.084*sha)*sh;
            float back=sat(-fall);
            float bounce=back*back*back*smoothstep(.0,.38,d);
            float ambient=.054+.067*bounce+.016*sha;
            vec3 night=(surf*.8+.2*tint)*ambient+vec3(.004,.009,.019);
            // Soft light from the rings falls off away from the equator.
            if(hasRings){
                float equator=1.-abs(dot(n,axis));
                vec3 reflected=uWorld==3?vec3(1.,.54,.37):vec3(.28,.61,1.);
                night+=reflected*(.044+.038*lum)*pow2(equator)*(1.-sha);
            }
            float rim=1.-z;
            float atmosphereDepth=rim*rim*sqrt(rim)*(.84+.16*rim);
            float airLight=diffuse(sat(ndl+.12));
            vec3 haze=atmosphere*(.23*rim*(.835+.165*rim)*airLight+.044*sha)*sh;
            vec3 ground=sunLit+night+haze;
            ground=mix(ground,airWhite,sat(atmosphereDepth*(.85*airLight+.09*sha)));
            // Preserve the silhouette on the night side without lifting
            // black levels across the whole planet.
            ground+=atmosphere*(.046+.11*bounce)*rim*rim*(1.-sha);
            ground+=tint*(.035+.18*bounce)*rim4;
            if(uWorld==2){
                float water=smoothstep(.03,.18,surf.g-surf.r)*smoothstep(-.12,.06,surf.b-surf.g);
                float glint=pow(max(.0,dot(n,normalize(sun+vec3(0.,0.,1.)))),39.);
                float shelf=water*smoothstep(.24,.58,surf.g);
                ground+=vec3(.024,.23,.29)*shelf*(.15+.13*sha);
                ground+=airWhite*glint*(.39+.18*glint)*water;
            }
            if(uWorld==1){
                // Dark basalt, red peripheral heat and sparse hotter cores.
                float heat=sat((.36-surf.r)*6.2);
                float core=smoothstep(.72,1.,heat);
                ground*=vec3(.94,.89,.88);
                float pulse=.94+.06*sin(uClock*.84+uv.x*(8.*PI)+uv.y*21.);
                ground+=vec3(.68,.085,.013)*heat*heat+vec3(.45,.49,.115)*core*pulse;
            }
            vec3 high=max(ground-.72,vec3(0.));
            ground=min(ground,vec3(.72))+.28*high/(.28+high);
            ground+=airWhite*(rim4*rim4*rim4)*(.105+facing*.68);
            col=mix(col,vec4(ground,1.),disk);
        }
    }
    // The belt lies outside the sphere. Its near side always passes in front.
    if(inBelt&&(pp.y<0.||d>1.-guard)){
        float depth=-pp.y*c/s;
        vec3 material=belt(rr);
        vec3 pos=vec3(p,depth);
        float ray=max(0.,-dot(pos,sun));
        float shadow2=max(0.,rr*rr-ray*ray);
        float penumbra=smoothstep(.91*.91,1.06*1.06,shadow2);
        float dust=0.;
        if(uRadius>120.){
            float phase=atan(pp.y/s,pp.x)*550.+uClock*.75/(rr*sqrt(rr));
            dust=(hash(floor(vec2(rr*500.,phase)))-.5)*smoothstep(120.,420.,uRadius);
        }
        float side=sat(dot(p,dir)/rr*.6+.5);
        vec3 hue=mix(vec3(.40,.53,.74),vec3(.85,.90,1.),material.b);
        if(uWorld==3)hue=mix(vec3(.67,.43,.53),vec3(1.,.84,.62),material.b);
        float lum=(.27+.60*material.g+.05*dust)*(.20+.94*penumbra)*(.53+.60*side);
        // Icy grains forward-scatter at the sunward ansa. Keep gaps dark.
        float sheen=pow2(pow2(side))*material.g*penumbra;
        vec3 dustCol=hue*lum+tint*(.025+.007*dust+side*.034)+airWhite*.126*sheen;
        float opacity=sat(pow(material.r,.92)*(.80+.17*penumbra));
        // The far ring is behind the disc. Blend only the exposed fraction
        // across the limb instead of popping it in at half-pixel coverage.
        if(pp.y<0.)col.rgb=mix(col.rgb,dustCol,opacity);
        else col.rgb+=(dustCol-atmosphere*aura)*opacity*(1.-disk);
        col.a+=(1.-col.a)*opacity;
    }
    if(!isMoon&&fringe>0.){
        float radius=length(p-dir*.999);
        // The flare has concentric falloffs. Share one exponential between
        // them and integrate the thin diffraction spike over a pixel.
        float a=exp(-2.*radius), a2=a*a, a8=pow2(a2*a2);
        float light=1.08*a8+.46*a2*a*(1.+.43*radius)+.075*a;
        vec3 flare=airWhite*(1.7*pow2(a8*a8)*(1.+5.*radius))+(atmosphere*.88+airWhite*.30)*light;
        float hor=0.;
        float dy=abs(p.y-dir.y);
        if(dy<.028){
            float dx=abs(p.x-dir.x);
            float span=inversesqrt(1.+.166667*pow2(edge*698.));
            hor=span*bell(dy*698.*span)*exp(-dx*7.);
            flare+=tint*(hor*.36+bell(dy*132.)*.22*exp(-dx*6.));
        }
        float glow=(uWorld==2?.57:.79)*fringe;
        col.rgb+=flare*glow;
        col.a=sat(col.a+(.9*light+hor*.32)*glow);
    }
    // Premultiplied output preserves the fine atmosphere over the star field.
    float noise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    col.rgb+=((noise-.5)*.008)*min(col.a*68.,1.);
    col.a=max(col.a,max(col.r,max(col.g,col.b)));
    gl_FragColor=clamp(col,0.,1.);
}
