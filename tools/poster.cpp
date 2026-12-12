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
void glShaderSource(int,int,const char**,int*);
void glCompileShader(int);
void glGetShaderInfoLog(int,int,int*,char*);
void glAttachShader(int,int);
void glBindAttribLocation(int,int,const char*);
void glLinkProgram(int);
void glGetProgramInfoLog(int,int,int*,char*);
void glUseProgram(int);
void glActiveTexture(int);
void glGenTextures(int,int*);
void glBindTexture(int,int);
void glTexParameteri(int,int,int);
void glTexImage2D(int,int,int,int,int,int,int,int,const void*);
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
constexpr int MAXW=3200,MAXH=2200;
int prog;
string readfile(const string &s){ifstream f(s,ios::binary);return {istreambuf_iterator<char>(f),{}};}
void compile(int type,const char* s){
 int sh=glCreateShader(type);glShaderSource(sh,1,&s,0);glCompileShader(sh);
 char log[4096]={};glGetShaderInfoLog(sh,sizeof(log),0,log);fputs(log,stderr);
 glAttachShader(prog,sh);
}
int u(const char *s){return glGetUniformLocation(prog,s);}
void tex(int unit,const string &file){
 string s=readfile("dist/assets/"+file+".webp");
 int w,h;unsigned char *p=WebPDecodeRGBA((const uint8_t*)s.data(),s.size(),&w,&h);
 if(!p)exit(3);
 int t;glActiveTexture(0x84C0+unit);glGenTextures(1,&t);glBindTexture(3553,t);
 glTexParameteri(3553,0x2801,9729);glTexParameteri(3553,0x2800,9729);glTexParameteri(3553,0x2802,unit?33071:10497);glTexParameteri(3553,0x2803,33071);
 glTexImage2D(3553,0,6408,w,h,0,6408,5121,p);WebPFree(p);
}
void render(int n,const string&name,int w,int h,int r,float tilt,float angle,float sun,const string &suffix=""){
 tex(0,n==4?"ember":name);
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
 for(int i=0;i<w*h;i++){
   auto *p=&px[i*4];
   if(p[3]>0)for(int k=0;k<3;k++)p[k]=min(255,255*p[k]/p[3]);
 }
 for(int j=0;j<h/2;j++)for(int i=0;i<w*4;i++)swap(px[j*w*4+i],px[(h-j-1)*w*4+i]);
 uint8_t *out=nullptr;size_t size=WebPEncodeRGBA(px.data(),w,h,4*w,93,&out);
 string path="dist/assets/"+name+suffix+".webp";
 auto f=fopen(path.c_str(),"wb");fwrite(out,1,size,f);fclose(f);WebPFree(out);
 fprintf(stderr,"%s  %zuk\n",path.c_str(),size/1000);
}
int main(int argc,char**argv){
 E d=eglGetDisplay(0);
 if(!eglInitialize(d,0,0))return 2;
 int config[]={0x3033,1,0x3040,4,0x3021,8,0x3022,8,0x3023,8,0x3024,8,0x3038};
 E cfg;int count=0;eglChooseConfig(d,config,&cfg,1,&count);if(!count)return 3;
 int sz[]={0x3057,MAXW,0x3056,MAXH,0x3038};
 E pb=eglCreatePbufferSurface(d,cfg,sz);
 int es[]={0x3098,2,0x3038};E ctx=eglCreateContext(d,cfg,0,es);
 if(!eglMakeCurrent(d,pb,pb,ctx))return 4;
 prog=glCreateProgram();
 compile(0x8B31,"attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}");
 compile(0x8B30,readfile("dist/planet.frag").c_str());
 glBindAttribLocation(prog,0,"a");glLinkProgram(prog);char log[4096]={};glGetProgramInfoLog(prog,sizeof(log),0,log);fputs(log,stderr);
 glUseProgram(prog);
 tex(1,"rings");
 render(0,"caelum",2700,1680,540,.275,.391,.87,"-still");
 if(argc>1)return 0;
 render(1,"ember",1664,1664,520,.155,-.24,.97,"-still");
 render(2,"pelagos",1664,1664,520,.289,.15,.83,"-still");
 render(3,"vesper",2700,1728,540,.41,-.42,1.05,"-still");
 render(4,"satellite",240,240,119,.27,.18,.91);
 const string names[]={"caelum","ember","pelagos","vesper"};
 for(int i=0;i<4;i++)render(i,names[i],160,160,67,.25,(i==3?-.42:.39),.82,"-thumb");
}
