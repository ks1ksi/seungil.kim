precision highp float;
uniform sampler2D uSurface;
uniform sampler2D uRings;
uniform vec2 uResolution;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uRotation;
uniform float uIncline;
uniform float uRoll;
uniform float uSun;
uniform int uWorld;
uniform float uClock;

const float PI = 3.14159265359;
const float INNER=1.09, OUTER=2.45;
float sat(float a) {return clamp(a,0.0,1.0);}
float pow2(float a){return a*a;}
float bell(float a){return exp(-a*a);}
float hash(vec2 p) {
    vec3 f=fract(p.xyx*vec3(.1031,.11369,.13787));
    f+=dot(f,f.yzx+19.19);
    return fract((f.x+f.y)*f.z);
}
vec3 belt(float r){
    if(uWorld==3)r=1.82+(r-1.82)*1.20;
    vec3 material=texture2D(uRings,vec2(clamp((r-1.)*.625,.0,1.),.5)).rgb;
    material.r*=smoothstep(INNER,1.18,r)*(1.-smoothstep(2.26,OUTER,r));
    return material;
}
void main(){
    vec2 p=(gl_FragCoord.xy-uCenter)/uRadius;
    float d=length(p);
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
    float facing=pow(sat(.47+.53*fall),2.7);
    float fringe=1.-smoothstep(1.13,1.53,d);
    float disk=smoothstep(-edge*.7,edge*.7,1.-d);
    float aura=0.;
    // Opaque surfaces hide the sky. Skip the five halo exponentials there.
    if(disk<1.&&fringe>0.&&!isMoon){
        float outside=max(0.,d-1.);
        aura=(.43*exp(-95.*outside)+.34*exp(-15.*outside)+.22*exp(-4.*outside)+.10*exp(-2.2*outside))*facing;
        aura=(aura*1.01+.014*exp(-13.*outside))*fringe;
    }
    vec4 col=vec4(atmosphere*aura,aura*.65);
    // Keep each 2x2 derivative group intact at the antialiased edge. The
    // surface and the far ring both need neighboring UVs for mip selection.
    float guard=2.2*edge;
    if(d<1.+guard){
        float z=sqrt(max(0.,1.-d*d));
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
            float nt=pow(max(0.,ndl),.72);
            vec3 sunLit=surf*((uWorld==2?.90:1.01)*nt+.084*sha)*sh;
            float back=sat(-fall);
            float bounce=back*back*back*smoothstep(.0,.38,d);
            float ambient=.051+.052*bounce+.016*sha;
            vec3 night=(surf*.76+.24*tint)*ambient;
            night+=vec3(.005,.010,.020);
            float atmosphereDepth=pow(sat(1.-z),2.6);
            float airLight=pow(sat(ndl+.12),.76);
            vec3 haze=atmosphere*(.23*pow(sat(1.-z),1.1)*airLight+.044*sha)*sh;
            vec3 ground=sunLit+night+haze;
            ground=mix(ground,airWhite,sat(atmosphereDepth*(.85*airLight+.09*sha)));
            ground+=tint*(.035+.18*bounce)*rim4;
            if(uWorld==2){
                float water=smoothstep(.03,.18,surf.g-surf.r)*smoothstep(-.12,.06,surf.b-surf.g);
                float glint=pow(max(.0,dot(n,normalize(sun+vec3(0.,0.,1.)))),39.);
                ground+=airWhite*glint*.41*water;
            }
            if(uWorld==1){
                // Dark basalt, red peripheral heat and sparse hotter cores.
                float heat=sat((.36-surf.r)*6.2);
                float core=smoothstep(.72,1.,heat);
                ground*=vec3(.94,.89,.88);
                ground+=vec3(.64,.078,.012)*heat*heat+vec3(.44,.42,.086)*core;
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
        float shadow=length(pos+ray*sun);
        float penumbra=smoothstep(.91,1.06,shadow);
        float dust=0.;
        if(uRadius>120.){
            float phase=atan(pp.y/s,pp.x)*550.+uClock*.75/pow(rr,1.5);
            dust=(hash(floor(vec2(rr*500.,phase)))-.5)*smoothstep(120.,420.,uRadius);
        }
        float side=sat(dot(p,dir)/rr*.6+.5);
        vec3 hue=mix(vec3(.40,.53,.74),vec3(.85,.90,1.),material.b);
        if(uWorld==3)hue=mix(vec3(.67,.43,.53),vec3(1.,.84,.62),material.b);
        float lum=(.28+.57*material.g+.052*dust)*(.23+.91*penumbra)*(.55+.58*side);
        vec3 dustCol=hue*lum+tint*(.028+.007*dust+side*.039);
        float opacity=sat(pow(material.r,.92)*(.80+.17*penumbra));
        // The far ring is behind the disc. Blend only the exposed fraction
        // across the limb instead of popping it in at half-pixel coverage.
        if(pp.y<0.)col.rgb=mix(col.rgb,dustCol,opacity);
        else col.rgb+=(dustCol-atmosphere*aura)*opacity*(1.-disk);
        col.a+=(1.-col.a)*opacity;
    }
    if(!isMoon&&fringe>0.){
        float radius=length(p-dir*.999);
        float light=1.08*exp(-radius*16.)+.46*exp(-radius*5.6)+.075*exp(-radius*1.99);
        vec3 flare=airWhite*(1.7*exp(-radius*59.))+(atmosphere*.88+airWhite*.30)*light;
        float hor=bell((p.y-dir.y)*698.)*exp(-abs(p.x-dir.x)*7.);
        flare+=tint*(hor*.36+bell((p.y-dir.y)*132.)*.22*exp(-abs(p.x-dir.x)*6.));
        float glow=(uWorld==2?.57:.79)*fringe;
        col.rgb+=flare*glow;
        col.a=sat(col.a+(.9*light+hor*.32)*glow);
    }
    // Premultiplied output preserves the fine atmosphere over the star field.
    col.rgb+=((hash(gl_FragCoord.xy)-.5)*.012)*min(col.a*68.,1.);
    col.a=max(col.a,max(col.r,max(col.g,col.b)));
    gl_FragColor=clamp(col,0.,1.);
}
