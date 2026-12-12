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
float sat(float a) {return clamp(a,0.0,1.0);}
float pow2(float a){return a*a;}
float bell(float a){return exp(-a*a);}
float hash(vec2 p) {
    vec3 f=fract(p.xyx*vec3(.1031,.11369,.13787));
    f+=dot(f,f.yzx+19.19);
    return fract((f.x+f.y)*f.z);
}
vec3 belt(float r){
    return texture2D(uRings,vec2(clamp((r-1.)*.625,.0,1.),.5)).rgb;
}
void main(){
    vec2 p=(gl_FragCoord.xy-uCenter)/uRadius;
    float d=length(p);
    float edge=1.0/uRadius;
    float co=cos(uRoll),si=sin(uRoll);
    vec2 pp=vec2(p.x*co+p.y*si,p.y*co-p.x*si);
    float c=cos(uIncline),s=sin(uIncline);
    vec3 axis=vec3(-si*c,co*c,s);
    float depth=-pp.y*c/s;
    float rr=length(vec2(pp.x,pp.y/s));
    bool hasRings=(uWorld==0||uWorld==3);
    bool isMoon=(uWorld==4);
    bool inBelt=hasRings&&rr>=1.07&&rr<2.47;
    if(!inBelt&&d>1.54){gl_FragColor=vec4(0.);return;}
    vec2 dir=vec2(-cos(uSun),sin(uSun));
    float sunZ=uWorld==2?-.086:(isMoon?-.34:-.26);
    vec3 sun=normalize(vec3(dir,sunZ));
    vec3 atmosphere=vec3(.22,.53,1.);
    vec3 airWhite=vec3(.81,.94,1.0);
    vec3 tint=vec3(.68,.82,1.);
    if(uWorld==1){
        atmosphere=vec3(1.0,.32,.12);airWhite=vec3(1.0,.86,.64);tint=vec3(1.,.79,.59);
    }else if(uWorld==2){
        atmosphere=vec3(.1,.7,.92);airWhite=vec3(.84,.99,1.);tint=vec3(.52,.98,1.0);
    }else if(uWorld==3){
        atmosphere=vec3(.63,.33,1.);airWhite=vec3(1.,.86,.96);tint=vec3(.93,.66,1.);
    }
    float fall=dot(p/max(.0001,d),dir);
    float facing=pow(sat(.47+.53*fall),2.7);
    float outside=max(0.,d-1.);
    float aura=(.43*exp(-95.*outside)+.34*exp(-15.*outside)+.22*exp(-4.*outside)+.10*exp(-2.2*outside))*facing;
    float fringe=1.-smoothstep(1.13,1.53,d);
    aura=(aura*1.01+.014*exp(-13.*outside))*fringe;
    vec4 col=isMoon?vec4(0.):vec4(atmosphere*aura,aura*.65);
    float disk=smoothstep(-edge*.7,edge*.7,1.-d);
    float z=sqrt(max(0.,1.-d*d));
    if(disk>0.){
        vec3 n=vec3(p,z);
        float latitude=asin(clamp(dot(n,axis),-.99999,.99999));
        float longitude=atan(pp.x,z*c-pp.y*s);
        vec2 uv=vec2(.5+uRotation+longitude/(2.*PI),.5-latitude/PI);
        vec3 surf=texture2D(uSurface,uv).rgb;
        float ndl=dot(sun,n);
        float lum=dot(surf,vec3(.24,.59,.17));
        float incidence=max(0.,ndl+.02);
        float sha=smoothstep(-.17,.29,ndl);
        float sh=1.;
        // The same ring plane both occludes the planet and intercepts rays to the sun.
        if(hasRings){
            float ray=-dot(n,axis)/max(.012,dot(sun,axis));
            float hitR=length(n+sun*max(0.,ray));
            vec3 occluder=belt(hitR);
            sh=1.-.72*occluder.r*smoothstep(0.,.05,ray)*smoothstep(.06,.32,dot(sun,axis));
        }
        if(isMoon){
            float b1=texture2D(uSurface,uv+vec2(.002,0.)).r;
            float b2=texture2D(uSurface,uv+vec2(0.,.003)).r;
            float bump=(b1+b2-2.*surf.r)*1.75;
            float brightness=pow(incidence,.58)*(.32+.77*lum);
            vec3 rock=vec3(.90,.90,.89)*(max(.0,brightness+bump*sha*.92));
            rock+=vec3(.022,.04,.071)*(.5+lum)+vec3(.25,.41,.62)*pow(1.-z,4.)*.5;
            col=mix(vec4(0.),vec4(rock,1.),disk);
        }else{
            float nt=pow(max(0.,ndl),.72);
            vec3 sunLit=surf*(1.07*nt+.091*sha)*sh;
            float ambient=.023+.066*pow(sat(-fall),3.)+.014*sha;
            vec3 night=(surf*.76+.24*tint)*ambient;
            night+=vec3(.004,.009,.023);
            float atmosphereDepth=pow(sat(1.-z),2.6);
            float airLight=pow(sat(ndl+.12),.76);
            float glint=pow(max(.0,dot(n,normalize(sun+vec3(0.,0.,1.)))),24.);
            vec3 haze=atmosphere*(.28*pow(sat(1.-z),1.1)*airLight+.055*sha)*sh;
            vec3 ground=sunLit+night+haze;
            ground=mix(ground,airWhite,sat(atmosphereDepth*(.99*airLight+.12*sha)));
            ground+=tint*(.022+.2*pow(sat(-fall),3.))*pow(1.-z,4.);
            if(uWorld==2)ground+=airWhite*glint*.64*(.99-surf.r);
            if(uWorld==1)ground+=vec3(1.,.102,.018)*pow(sat((.315-surf.r)*9.),3.)*.36;
            ground+=airWhite*pow(1.-z,12.)*(.12+facing*.9);
            col=mix(col,vec4(ground,1.),disk);
        }
    }
    if(inBelt&&(depth>z||disk<.5)){
        vec3 material=belt(rr);
        vec3 pos=vec3(p,depth);
        float ray=max(0.,-dot(pos,sun));
        float shadow=length(pos+ray*sun);
        float penumbra=smoothstep(.91,1.06,shadow);
        float dust=hash(floor(vec2(rr*954.,atan(pp.y/s,pp.x)*1191.+uClock*1.4/pow(rr,1.5))));
        float side=sat(dot(p,dir)/rr*.6+.5);
        vec3 hue=mix(vec3(.44,.59,.79),vec3(.91,.90,.91),material.b);
        if(uWorld==3)hue=mix(vec3(.68,.47,.61),vec3(1.,.83,.67),material.b);
        float lum=(.26+.64*material.g+.16*dust)*(.22+.96*penumbra)*(.57+.65*side);
        vec3 dustCol=hue*lum+tint*(.031+.014*dust+side*.043);
        float opacity=sat(pow(material.r,.81)*(.89+.11*penumbra));
        col=vec4(mix(col.rgb,dustCol,opacity),col.a+(1.-col.a)*opacity);
    }
    if(!isMoon){
        float radius=length(p-dir*.999);
        float light=1.08*exp(-radius*16.)+.46*exp(-radius*5.6)+.075*exp(-radius*1.99);
        vec3 flare=airWhite*(1.7*exp(-radius*59.))+(atmosphere*.88+airWhite*.30)*light;
        float hor=bell((p.y-dir.y)*698.)*exp(-abs(p.x-dir.x)*7.);
        flare+=tint*(hor*.36+bell((p.y-dir.y)*132.)*.22*exp(-abs(p.x-dir.x)*6.));
        col.rgb+=flare*fringe;
        col.a=sat(col.a+(.9*light+hor*.32)*fringe);
    }
    // Premultiplied output preserves the fine atmosphere over the star field.
    col.rgb+=((hash(gl_FragCoord.xy)-.5)*.012)*min(col.a*68.,1.);
    col.a=max(col.a,max(col.r,max(col.g,col.b)));
    gl_FragColor=clamp(col,0.,1.);
}
