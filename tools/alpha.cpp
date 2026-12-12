// Quantize the alpha channel, compensating color against the site sky.
// This preserves wispy ring edges without shipping per-pixel alpha noise.
#include <cstdlib>
#include <cmath>
#include <cstdio>
#include <cstdint>
#include <algorithm>
using namespace std;
int main(int argc,char**argv) {
 int step=atoi(argv[1]);uint8_t pixels[8192];
 while(auto n=fread(pixels,4,2048,stdin)){
   for(int i=0;i<n;i++){
     auto* p=pixels+i*4;
     int alpha=p[3];
     if(alpha<3){p[0]=p[1]=p[2]=p[3]=0; continue;}
     if(alpha>=253){p[3]=255;continue;}
     int q=min(255,((alpha+step-1)/step)*step);
     int fog[]={6,10,20};
     for(int k=0;k<3;k++)p[k]=(alpha*p[k]+(q-alpha)*fog[k]+(q/2))/q;
     p[3]=q;
   }
   fwrite(pixels,4,n,stdout);
 }
}
