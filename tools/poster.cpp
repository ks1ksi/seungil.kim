// Headless stills for hardware without WebGL and for the planet picker.
// g++ -O3 tools/poster.cpp -l:libwebp.so.7 -l:libGLESv2.so.2 -l:libEGL.so.1 -o /tmp/poster && EGL_PLATFORM=surfaceless /tmp/poster
#include <cstdio>
#include <cstdint>
#include <cstdlib>
#include <cmath>
#include <algorithm>
#include <fstream>
#include <string>
#include <vector>
using namespace std;
extern "C" {
size_t WebPEncodeRGBA(const uint8_t*,int,int,int,float,uint8_t**);
unsigned char *WebPDecodeRGBA(const uint8_t*,size_t,int*,int*);
void WebPFree(void*);
using E=void*;
E eglGetDisplay(E);
int eglInitialize(E,int*,int*);
int eglChooseConfig(E,const int*,E*,int,int*);
E eglCreatePbufferSurface(E,E,const int*);
E eglCreateContext(E,E,E,const int*);
int eglMakeCurrent(E,E,E,E);
int glCreateShader(int);
int glCreateProgram();
unsigned glGetError();
const unsigned char *glGetString(int);
void glShaderSource(int,int,const char**,int*);
void glCompileShader(int);
void glGetShaderiv(int,int,int*);
void glGetShaderInfoLog(int,int,int*,char*);
void glAttachShader(int,int);
void glBindAttribLocation(int,int,const char*);
void glLinkProgram(int);
void glGetProgramiv(int,int,int*);
void glGetProgramInfoLog(int,int,int*,char*);
void glUseProgram(int);
void glActiveTexture(int);
void glGenTextures(int,int*);
void glBindTexture(int,int);
void glTexParameteri(int,int,int);
void glTexImage2D(int,int,int,int,int,int,int,int,const void*);
void glGenerateMipmap(int);
void glUniform2f(int,float,float);
void glUniform1f(int,float);
void glUniform1i(int,int);
int glGetUniformLocation(int,const char*);
void glViewport(int,int,int,int);
void glVertexAttribPointer(int,int,int,int,int,const void*);
void glEnableVertexAttribArray(int);
void glDrawArrays(int,int,int);
void glReadPixels(int,int,int,int,int,int,void*);
}
constexpr int MAXW=1740,MAXH=1230;
int prog;
[[noreturn]] void fail(const string &message){fprintf(stderr,"%s\n",message.c_str());exit(1);}
void checkGL(const string &step){
 if(auto err=glGetError())fail(step+" (GL error "+to_string(err)+")");
}
string readfile(const string &s){
 ifstream f(s,ios::binary);
 if(!f)fail("Cannot open "+s);
 return {istreambuf_iterator<char>(f),{}};
}
void compile(int type,const char* s){
 int sh=glCreateShader(type);glShaderSource(sh,1,&s,0);glCompileShader(sh);
 int ok=0;glGetShaderiv(sh,0x8B81,&ok); // GL_COMPILE_STATUS
 if(!ok){
   char log[4096]={};glGetShaderInfoLog(sh,sizeof(log),0,log);
   fail(string(type==0x8B31?"Vertex":"Fragment")+" shader compilation failed: "+log);
 }
 glAttachShader(prog,sh);
}
int u(const char *s){return glGetUniformLocation(prog,s);}
void tex(int unit,const string &file){
 string s=readfile("dist/assets/"+file+".webp");
 int w,h;unsigned char *p=WebPDecodeRGBA((const uint8_t*)s.data(),s.size(),&w,&h);
 if(!p)fail("Cannot decode texture "+file);
 static int textures[2]={};
 glActiveTexture(0x84C0+unit);
 if(!textures[unit])glGenTextures(1,&textures[unit]);
 glBindTexture(3553,textures[unit]);
 glTexParameteri(3553,0x2801,9987); // GL_LINEAR_MIPMAP_LINEAR, same as WebGL
 glTexParameteri(3553,0x2800,9729);glTexParameteri(3553,0x2802,unit?33071:10497);glTexParameteri(3553,0x2803,33071);
 glTexImage2D(3553,0,6408,w,h,0,6408,5121,p);WebPFree(p);
 glGenerateMipmap(3553);
 checkGL("Uploading "+file);
}
void render(int n,const string&name,int w,int h,float r,float tilt,float angle,float sun,int quality){
 glViewport(0,0,w,h);glUniform1i(u("uSurface"),0);glUniform1i(u("uRings"),1);
 glUniform2f(u("uResolution"),w,h);glUniform2f(u("uCenter"),w*.5f,h*.5f);
 glUniform1f(u("uRadius"),r);
 glUniform1f(u("uRotation"),0);
 glUniform1f(u("uIncline"),tilt);
 glUniform1f(u("uRoll"),angle);
 glUniform1f(u("uSun"),sun);
 glUniform1f(u("uClock"),0);
 glUniform1i(u("uWorld"),n);
 float v[]={-1,-1,3,-1,-1,3};
 glVertexAttribPointer(0,2,5126,0,0,v);glEnableVertexAttribArray(0);glDrawArrays(4,0,3);
 vector<uint8_t> px(w*h*4);
 glReadPixels(0,0,w,h,6408,5121,px.data());
 checkGL("Rendering "+name);
 // Quantize alpha before unpremultiplication. Compensate faint edges for the
 // dark sky, and retain more levels in full-size covers than in previews.
 const int levels=r<180?10:80;
 const int sky[]={5,10,20};
 for(int i=0;i<w*h;i++){
   auto *p=&px[i*4];
   int alpha=p[3];
   if(alpha<3){fill(p,p+4,0);continue;}
   int q=lround(255.*ceil(alpha*levels/255.)/levels);
   for(int k=0;k<3;k++)p[k]=min(255,(255*p[k]+sky[k]*(q-alpha)+q/2)/q);
   p[3]=q;
 }
 for(int j=0;j<h/2;j++)for(int i=0;i<w*4;i++)swap(px[j*w*4+i],px[(h-j-1)*w*4+i]);
 uint8_t *out=nullptr;size_t size=WebPEncodeRGBA(px.data(),w,h,4*w,quality,&out);
 string path="dist/assets/"+name+".webp";
 if(!size||!out)fail("Cannot encode "+path);
 ofstream f(path,ios::binary);
 f.write(reinterpret_cast<char*>(out),size);f.close();WebPFree(out);
 if(!f)fail("Cannot write "+path);
 fprintf(stderr,"%s  %zuk\n",path.c_str(),size/1000);
}
int main(int argc,char**){
 E d=eglGetDisplay(0);
 if(!eglInitialize(d,0,0))fail("Cannot initialize EGL");
 int config[]={0x3033,1,0x3040,4,0x3021,8,0x3022,8,0x3023,8,0x3024,8,0x3038};
 E cfg;int count=0;
 if(!eglChooseConfig(d,config,&cfg,1,&count)||!count)fail("No suitable EGL configuration");
 int sz[]={0x3057,MAXW,0x3056,MAXH,0x3038};
 E pb=eglCreatePbufferSurface(d,cfg,sz);
 int es[]={0x3098,2,0x3038};E ctx=eglCreateContext(d,cfg,0,es);
 if(!pb||!ctx||!eglMakeCurrent(d,pb,pb,ctx))fail("Cannot create offscreen GLES context");
 prog=glCreateProgram();
 compile(0x8B31,"attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}");
 string fragment=readfile("dist/planet.frag");
 const auto extensions=glGetString(0x1F03); // GL_EXTENSIONS
 if(extensions){
   string list=reinterpret_cast<const char*>(extensions);
   if(list.find("GL_EXT_shader_texture_lod")!=string::npos&&list.find("GL_OES_standard_derivatives")!=string::npos)
     fragment="#extension GL_OES_standard_derivatives : enable\n#extension GL_EXT_shader_texture_lod : enable\n#define PERIODIC_LOD 1\n"+fragment;
 }
 compile(0x8B30,fragment.c_str());
 glBindAttribLocation(prog,0,"a");glLinkProgram(prog);
 int ok=0;glGetProgramiv(prog,0x8B82,&ok); // GL_LINK_STATUS
 if(!ok){
   char log[4096]={};glGetProgramInfoLog(prog,sizeof(log),0,log);
   fail(string("Program link failed: ")+log);
 }
 glUseProgram(prog);
 tex(1,"rings");
 // Render at display resolution so mip selection and shader detail match live views.
 struct World{string name;float tilt,roll,sun;int w,h,pw,ph;};
 const World worlds[]={
   {"caelum",.275f,.391f,.87f,1740,1083,540,336},
   {"ember",.155f,-.24f,.97f,1230,1230,160,160},
   {"pelagos",.289f,.15f,.83f,1230,1230,160,160},
   {"vesper",.41f,-.42f,1.05f,1740,1114,250,160}
 };
 for(int i=0;i<4;i++){
   const auto &[name,tilt,roll,sun,w,h,pw,ph]=worlds[i];
   bool ringed=i==0||i==3;
   float span=ringed?5.f:3.2f;
   tex(0,name);
   render(i,name+"-cover",w,h,w/span,tilt,roll,sun,87);
   render(i,name+"-preview",pw,ph,pw/span,tilt,roll,sun,68);
   render(i,name+"-thumb",160,160,ringed?56:68,tilt,roll,sun,91);
   if(argc>1)return 0;
 }
 tex(0,"ember");
 render(4,"satellite",240,240,119,.27,.18,.91,93);
}
