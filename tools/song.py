# Cheese Rush, the song. Every sound in it is computed here, the cat included.
#   pip install numpy scipy
#   python3 tools/song.py song.wav
#   ffmpeg -i song.wav -c:a libmp3lame -b:a 96k -map_metadata -1 -id3v2_version 0 static/assets/rooftop-rush.mp3
# src/sound.mjs jumps between the bars below, so keep them in step:
#   0 intro, 4 verse, 12 build, 16 chorus, 32 the pigeon, 40 chorus a tone up, 56 outro
import numpy as np,sys
from scipy.signal import fftconvolve,butter,sosfilt,sosfilt_zi
from scipy.io import wavfile
SR=44100;BPM=150;B=60/BPM;BAR=4*B;BARS=60;N=int((BARS*BAR+3)*SR);rng=np.random.default_rng(7)
bus={k:np.zeros((N,2)) for k in('drum','bass','saw','wide','lead','pluck','meow','fx','cue')};kicks=[]
hz=lambda m:440*2**((m-69)/12)
def put(b,t,x,g=1,pan=0):
    i=int(t*SR)
    if x.ndim==1:x=np.stack([x*np.sqrt(.5*(1-pan)),x*np.sqrt(.5*(1+pan))],1)*1.2
    j=min(N,i+len(x));bus[b][i:j]+=g*x[:j-i]
T=lambda d:np.arange(int(d*SR))/SR
def env(t,d,a=.004,r=.03):return np.clip(t/a,0,1)*np.clip((d-t)/r,0,1)
def filt(x,f,kind,o=2):return sosfilt(butter(o,f,kind,fs=SR,output='sos'),x,axis=0)
def saw(f,t,ph):
    p=(np.cumsum(np.broadcast_to(f,t.shape))/SR+ph)%1;dt=np.broadcast_to(f,t.shape)/SR;y=2*p-1
    a=p<dt;u=p[a]/dt[a];y[a]-=u+u-u*u-1;a=p>1-dt;u=(p[a]-1)/dt[a];y[a]-=u*u+u+u+1;return y
def super_(m,d,bright=9000,det=.13):
    t=T(d);o=np.zeros((len(t),2))
    for k,c in enumerate(np.linspace(-1,1,7)):
        s=saw(hz(m+c*det),t,rng.random());g=1 if k==3 else .62;o[:,0]+=s*g*(1-.75*c)*.5;o[:,1]+=s*g*(1+.75*c)*.5
    return o*env(t,d,.006,.05)[:,None]*.2
def pluck(m,d=.5,bright=1.,dec=5,odd=False):
    t=T(d);f=hz(m);y=0
    for k in range(1,min(22,int(16000/f))+1):
        if odd and k%2==0:continue
        y=y+np.sin(2*np.pi*f*k*t+.3*k)/k**(1.25/bright)*np.exp(-t*(dec+k*1.9/bright))
    return y*env(t,d,.002,.05)
def bell(m,d=1.4):
    t=T(d);f=hz(m);return(np.sin(2*np.pi*f*t+1.7*np.exp(-t*9)*np.sin(2*np.pi*f*3.5*t))*np.exp(-t*3.2)+.3*np.sin(2*np.pi*f*4*t)*np.exp(-t*11))*env(t,d,.002,.1)
def bass(m,d,drive=1.6,growl=0):
    t=T(d);f=hz(m);y=np.sin(2*np.pi*f*t)*1.1
    for k in range(1,16):y+=np.sin(2*np.pi*f*k*t)*(.62/k)*np.exp(-t*(1.5+k*1.1))
    if growl:y+=growl*np.sin(2*np.pi*f*2*t+3.2*(.5+.5*np.sin(2*np.pi*5/ (2*B) *t))*np.sin(2*np.pi*f*t))
    return np.tanh(y*drive)*env(t,d,.004,.025)*.62
def res(x,f,q):# time varying formant, block based
    o=np.zeros_like(x);z1=z2=0.;n=128
    from scipy.signal import lfilter
    zi=np.zeros(2)
    for i in range(0,len(x),n):
        w=2*np.pi*f[i]/SR;al=np.sin(w)/(2*q);a0=1+al;o[i:i+n],zi=lfilter([al/a0,0,-al/a0],[1,-2*np.cos(w)/a0,(1-al)/a0],x[i:i+n],zi=zi)
    return o
def meow(m,d,style=0):# "nya-ang": i -> a -> o, with a scoop into the note
    t=T(d);u=t/d;p=m-3.5*np.exp(-t*26)-(2.2*np.clip((u-.72)/.28,0,1)**2 if style==0 else 0)+.22*np.sin(2*np.pi*6.2*t)*np.clip((t-.16)/.15,0,1)
    s=saw(hz(p),t,0)*.8+.05*rng.standard_normal(len(t))
    k=np.clip(u/.28,0,1);k=k*k*(3-2*k);e=np.clip((u-.62)/.38,0,1)
    f1=(330+(880-330)*k)*(1-e)+520*e;f2=(2500+(1500-2500)*k)*(1-e)+1050*e;f3=np.full_like(t,3300.)
    y=res(s,f1,5)*1.+res(s,f2,8)*.85+res(s,f3,8)*.35+.10*np.sin(2*np.pi*np.cumsum(hz(p))/SR)
    return y*env(t,d,.02,.09)*(.75+.25*np.sin(np.pi*np.clip(u,0,1)))*2.1
def lead(m,d,pm=None):
    t=T(d);g=np.exp(-t*34);p=m+((pm-m)*g if pm else 0)+.13*np.sin(2*np.pi*5.6*t)*np.clip((t-.2)/.2,0,1);f=hz(p)
    y=.55*saw(f*1.004,t,.1)+.55*saw(f*.996,t,.6)+.5*np.sign(np.sin(2*np.pi*np.cumsum(f)/SR))*.7+.35*np.sin(2*np.pi*np.cumsum(f*2)/SR)
    y=filt(y,5200,'low');return y*env(t,d,.006,.04)*(.62+.38*np.exp(-t*7))*.36
def noise(d):return rng.standard_normal((int(d*SR),2))
def kick(t,g=1,side=True):
    x=T(.34);f=46+150*np.exp(-x*38);y=np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-x*8.5)+.35*np.exp(-x*420)*rng.standard_normal(len(x));put('drum',t,np.tanh(y*1.7)*.78,g)
    if side:kicks.append(t)
def snare(t,g=1):
    x=T(.24);n=filt(noise(.24),[900,11000],'band')*np.exp(-x*17)[:,None]*.5;b=np.sin(2*np.pi*(190+70*np.exp(-x*40))*x)*np.exp(-x*22)*.5;put('drum',t,n+b[:,None],g)
def clap(t,g=1):
    x=T(.22);e=sum(np.where(x>=o,np.exp(-(x-o)*(90 if o<.02 else 19)),0) for o in(0,.010,.021));put('drum',t,filt(noise(.22),[1100,7500],'band')*e[:,None]*.36,g)
def hat(t,g=1,op=False):
    d=.22 if op else .05;x=T(d);put('drum',t,filt(noise(d),8200,'high')*np.exp(-x*(16 if op else 75))[:,None]*.2,g,)
def crash(t,g=1):
    x=T(2.2);put('fx',t,filt(noise(2.2),4200,'high')*np.exp(-x*2.4)[:,None]*.2,g)
def riser(t,d,g=1):
    x=T(d);u=x/d;n=noise(d);a=filt(n,[600,2400],'band')*(1-u)[:,None]+filt(n,[2500,11000],'band')*u[:,None];s=np.sin(2*np.pi*np.cumsum(220*2**(u*u*3))/SR)*.13;put('fx',t,(a*.22+s[:,None])*(u**2)[:,None],g)
def boom(t,g=1):
    x=T(1.8);put('fx',t,np.sin(2*np.pi*np.cumsum(34+75*np.exp(-x*7))/SR)*np.exp(-x*2.3)*.9,g)
def zap(t,g=1,up=False):
    x=T(.3);u=x/.3;f=hz(72+(24*u if up else -30*u));put('fx',t,np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-x*9)*.3,g)
at=lambda bar,s=0:bar*BAR+s*B/2     # s = eighth notes
CH={'G':[55,59,62,66],'A':[57,61,64,66],'F#m':[54,57,61,64],'Bm':[54,59,62,66],'D':[54,57,62,66],'A/C#':[52,57,61,64],'Em':[55,59,62,64],'F#':[54,58,61,64]}
RT={'G':31,'A':33,'F#m':30,'Bm':35,'D':26+12,'A/C#':37,'Em':28,'F#':30}
_=0
HA=[[71,_,74,_,78,-1,76,74],[76,-1,-1,73,-1,69,_,71],[73,_,76,_,81,-1,78,76],[78,-1,-1,74,-1,71,_,69],[71,_,74,_,78,-1,81,83],[81,-1,-1,76,-1,78,76,73],[74,-1,-1,78,-1,-1,81,-1],[78,-1,-1,-1,_,69,71,74]]
HB=HA[:4]+[[83,_,81,_,78,-1,74,78],[76,-1,78,-1,81,-1,85,-1],[86,-1,-1,83,-1,-1,78,-1],[81,-1,-1,-1,-1,_,_,_]]
PA=['G','A','F#m','Bm','G','A','D','A/C#'];PB=['G','A','F#m','Bm','Em','A','Bm','A']
def notes(row):
    o=[];i=0
    while i<8:
        if row[i]>0:
            j=i+1
            while j<8 and row[j]==-1:j+=1
            o.append((i,row[i],j-i));i=j
        else:i+=1
    return o
SCALE=[n for n in range(40,110) if n%12 in(1,2,4,6,7,9,11)]
third=lambda m:SCALE[SCALE.index(m)-2] # below, inside D major
def groove(b,fill=False,four=True,g=1):
    for q in range(4):
        if four or q in(0,2):kick(at(b,q*2),g)
        if q%2:snare(at(b,q*2),.8*g);clap(at(b,q*2),.8*g)
    for s in range(16):
        t=at(b)+s*B/4+(.012 if s%2 else 0);hat(t,(.9 if s%4==2 else .4+.15*(s%2==0))*g,op=s%4==2)
    if fill:
        for s in(12,13,14,15):snare(at(b)+s*B/4,.35+.12*(s-12))
def chorus(b0,rows,prog,tr=0,big=False):
    pm=None
    for i,(row,c) in enumerate(zip(rows,prog)):
        b=b0+i;groove(b,fill=i%8 in(3,7));
        for s,l,g in((0,1.5,1),(1.5,1.5,.9),(3,1,.85),(4,1.5,1),(5.5,1.5,.9),(7,1,.85)):
            for m in CH[c]+[CH[c][0]+12]+([CH[c][1]+12] if big else []):put('saw',at(b,s),super_(m+tr,l*B/2*.93),.30*g);put('wide',at(b,s),super_(m+tr+12,l*B/2*.9,det=.19),.19*g)
        for s,o in((0,0),(1,0),(2.5,12),(3,0),(4,0),(5,12),(6,0),(7,7 if i%2 else 12)):put('bass',at(b,s),bass(RT[c]+tr+(o if RT[c]+o<50 else 0),B/2*.86),.62)
        for s,m,l in notes(row):
            put('lead',at(b,s),lead(m+tr,l*B/2*.95,pm),.8);put('pluck',at(b,s),bell(m+tr+12,.7),.10)
            if big:put('lead',at(b,s),lead(third(m)+tr,l*B/2*.9),.34)
            pm=m+tr
        ar=CH[c]+[m+12 for m in CH[c]]
        for s in range(16):put('pluck',at(b)+s*B/4,pluck(ar[[0,2,4,6,3,5,7,5,2,4,6,7,5,6,4,2][s]]+tr+12,.22,1.0,9),.085,pan=.55*(-1)**s)
        if i%4==3:put('meow',at(b,4 if i%8==3 else 4.5),meow(78+tr if i%8==3 else 74+tr,B*1.25),.42,pan=.15)
# intro: a music box and a cat
for b,c in enumerate(['G','A','Bm','D']):
    for s,m,l in notes(HA[[0,1,3,6][b]]):put('pluck',at(b,s),bell(m+12,1.5),.30,pan=.2*(-1)**s)
    for m in CH[c]:put('pluck',at(b),pluck(m,1.5,.55,1.4),.20)
    if b>1:
        for s in range(8):hat(at(b,s)+.0,.35+.1*b)
put('meow',at(1,5),meow(81,B*1.1),.5,-.2);put('meow',at(3,4),meow(78,B*1.5),.62,.15);riser(at(2),2*BAR,.55)
for s in(12,13,14,15):snare(at(3)+s*B/4,.3+.1*(s-12))
# verse
VM=[[_,66,69,_,71,_,69,66],[64,_,_,66,64,_,61,_],[_,69,71,_,73,_,71,69],[66,-1,_,_,_,_,_,_],[_,66,69,_,71,_,74,71],[73,_,_,71,69,_,71,73],[74,-1,-1,_,71,_,69,_],[66,-1,-1,_,_,_,_,_]]
crash(at(4),.8)
for i,c in enumerate(['Bm','A','G','D','Bm','A','G','F#']):
    b=4+i;groove(b,fill=i in(3,7),four=i>=4,g=.92)
    for s,o in((0,0),(1.5,0),(3,12),(4,0),(5.5,7),(7,12)):put('bass',at(b,s),bass(RT[c]+o,B/2*.8),.60)
    for s,m,l in notes(VM[i]):put('pluck',at(b,s),pluck(m+12,.55,1.25,4.2,True),.40);put('pluck',at(b,s)+.75*B,pluck(m+12,.4,.8,6),.10,.6)
    for s in(1,3,5,7):
        for m in CH[c]:put('pluck',at(b,s),pluck(m+12,.18,1.1,12),.11,pan=.35*(-1)**m)
    if i in(3,7):put('meow',at(b,3),meow(78,B*.7,1),.50,-.25);put('meow',at(b,5),meow(81 if i==3 else 82,B*1.2),.56,.25)
# build: rolls and rising chords, then the cut-in hits on its third bar
crash(at(12),.7);riser(at(12),2*BAR*.98,.7)
for i,c in enumerate(['Em','F#m','G','A']):
    b=12+i
    for s in range(8):
        if i<2:
            kick(at(b,s) if s%2==0 else at(b,s),.8 if s%2==0 else 0,side=s%2==0)
            for m in CH[c]:put('saw',at(b,s),super_(m+(12 if s%4==3 else 0),B/2*.55),.16+.02*s+.05*i)
            put('bass',at(b,s),bass(RT[c]+(12 if s%2 else 0),B/2*.8),.5)
    for s in range(8 if i==0 else 16):
        if i<2:snare(at(b)+s*BAR/(8 if i==0 else 16),.25+.3*(i*16+s)/32)
    if i<2:
        for s,m,l in notes([[71,_,74,_,76,-1,78,-1],[76,_,78,_,81,-1,85,-1]][i]):put('lead',at(b,s),lead(m,l*B/2*.9),.62)
boom(at(14),1.1);crash(at(14),1);zap(at(14),1.2);riser(at(14),2*BAR*.87,1.15)
for k,s in enumerate(np.arange(0,14)):
    m=[62,66,69,71,74,78,81,83,86,90,93,95,98,102][k];put('pluck',at(14,s),bell(m,.9),.26,pan=.4*(-1)**k)
for m in CH['G']+[43]:put('saw',at(14),super_(m,BAR*.97,det=.2),.24)
for m in CH['A']+[45]:put('saw',at(15),super_(m+0,BAR*.72,det=.2),.30)
put('meow',at(14,2),meow(74,B*.7,1),.6,-.35);put('meow',at(14,5),meow(78,B*.8,1),.68,.35);put('meow',at(15,2),meow(86,B*2.0),1.0)
for s in range(2):snare(at(15,5)+s*B/4,.5+.15*s)
put('cue',at(15,6.45),meow(81,B*.62,1),.85)
boom(at(16),1);crash(at(16),1.1);chorus(16,HA+HB,PA+PB);crash(at(24),.9)
# boss: half-time, darker
boom(at(32),1.2);crash(at(32),1)
for i,c in enumerate(['Bm','Bm','G','F#','Bm','Bm','Em','F#']):
    b=32+i;kick(at(b),1.1);kick(at(b,3),.9);kick(at(b,7),.7) if i%2 else None;snare(at(b,4),1.15);clap(at(b,4),1.1)
    for s in range(16):hat(at(b)+s*B/4,.5 if s%2==0 else .28)
    for s,o in((0,0),(1,0),(1.5,12),(3,0),(4,0),(5,1 if i%4==1 else 0),(5.5,12),(6.5,0),(7,3 if i%2 else -2)):put('bass',at(b,s),bass(RT[c]-(12 if RT[c]>34 else 0)+o+0,B/2*.7,2.3,.8),.60)
    for s,m,l in notes([[78,_,77,_,78,_,74,_],[71,-1,_,71,74,_,78,_],[79,_,78,_,74,_,71,_],[73,-1,_,70,73,_,76,_],[83,_,82,_,83,_,78,_],[74,-1,_,74,78,_,83,_],[79,_,76,_,79,_,83,_],[82,-1,-1,-1,85,-1,-1,-1]][i]):put('lead',at(b,s),lead(m-(0),l*B/2*.62),.66)
    for m in CH[c]:put('saw',at(b),super_(m,B*.8),.22);put('saw',at(b,3),super_(m,B*.5),.2)
    if i in(1,5):put('meow',at(b,5),meow(66,B*1.3),.7)
    if i>=6:
        for s in range(8*(i-5)):snare(at(b)+s*BAR/(8*(i-5)),.2+.045*(s/(i-5)))
riser(at(38),2*BAR*.87,1);put('cue',at(39,6.45),meow(83,B*.62,1),.85)
boom(at(40),1);crash(at(40),1.2);chorus(40,HA+HB,PA+PB,tr=2,big=True);crash(at(48),1)
# outro
crash(at(56),.8);tr=2
for i,c in enumerate(['G','A','D','D']):
    b=56+i
    if i<3:
        for s,m,l in notes(HA[[4,5,6][i]]):put('pluck',at(b,s),bell(m+12+tr,1.5),.3,pan=.2*(-1)**s)
    for m in CH[c]:put('pluck',at(b),pluck(m+tr,1.5,.7,1.4),.24)
    if i<2:
        for q in range(4):kick(at(b,q*2),.75-.1*i)
        for s in range(8):hat(at(b,s),.4)
put('bass',at(58),bass(RT['D']-0+tr,BAR*.9),.5);put('pluck',at(58,6),bell(98,2),.25);put('meow',at(58,4),meow(78,B*1.8),.75);kick(at(59),1);boom(at(59),.7)
for m in[50,57,62,66,69,76]:put('pluck',at(59),pluck(m+tr,2.4,.8,1.1),.24)
# mix
sc=np.ones(N);x=np.arange(int(.3*SR))/SR;d=1-.78*np.exp(-(x/.115)**2.2)
for k in kicks:
    i=int(k*SR);sc[i:i+len(d)]=np.minimum(sc[i:i+len(d)],d[:max(0,N-i)][:len(sc[i:i+len(d)])])
bus['saw']=filt(filt(bus['saw'],170,'high'),10500,'low')*sc[:,None];bus['bass']=bus['bass']*(.25+.75*sc)[:,None];bus['pluck']=filt(bus['pluck'],160,'high')*(.5+.5*sc)[:,None]
bus['wide']=filt(filt(bus['wide'],420,'high'),12500,'low')*sc[:,None];mid=bus['wide'].mean(1,keepdims=True);bus['wide']=mid*.5+(bus['wide']-mid)*2.4
mid=bus['saw'].mean(1,keepdims=True);bus['saw']=mid*.94+(bus['saw']-mid)*1.7
bus['meow']=filt(bus['meow'],260,'high');bus['cue']=filt(bus['cue'],260,'high');bus['lead']=filt(bus['lead'],280,'high')
def delay(x,t,fb,n=4):
    o=np.zeros_like(x)
    for k in range(1,n+1):
        i=int(t*k*SR);y=x[:-i];o[i:]+=(y if k%2 else y[:,::-1])*fb**k
    return o
ir=noise(1.7)*np.exp(-np.arange(int(1.7*SR))/SR*3.6)[:,None];ir=filt(filt(ir,380,'high'),7200,'low');ir/=np.sqrt((ir**2).sum(0))
send=bus['saw']*.16+bus['wide']*.3+bus['lead']*.26+bus['pluck']*.38+bus['meow']*.34+bus['fx']*.3+bus['drum']*.035+delay(bus['lead']*np.array([.2,1]),B*.75,.34)*.8+delay(bus['meow'],B*.75,.36)*.7
wet=np.stack([fftconvolve(send[:,i],ir[:,i])[:N] for i in(0,1)],1)*(.45+.55*sc)[:,None]
G=dict(drum=.80,bass=.52,saw=2.5,wide=2.5,cue=1.15,lead=1.35,pluck=1.35,meow=1.0,fx=.75)
mix=sum(bus[k]*g for k,g in G.items() if k!='cue')+wet*.62+delay(bus['lead'],B*.75,.3)*.22+delay(bus['meow'],B*.75,.33)*.2
# Everything holds its breath for the last beat before a chorus, except the cat.
t=np.arange(N)/SR
for b in(16,40):
    a,e=at(b)-B,at(b);mix*=(1-(1-.02)*np.clip((t-a)/.03,0,1)*(t<e-.002))[:,None]
mix=mix+bus['cue']*G['cue']
mix=mix+filt(mix,2600,'high')*.55;mix=filt(mix,28,'high')
# The verse leaves room, the build pulls back, and the chorus takes it all.
lv=np.interp(t/BAR,[0,4,4.01,12,12.01,15.99,16,32,32.01,38,39.99,40,56,56.01,60],[.86,.86,.74,.74,.70,.62,1.06,1.06,.94,.94,.72,1.12,1.12,.9,.9])
mix=np.tanh(mix*.82*np.where(lv>1,lv,1)[:,None])/np.tanh(1.)*np.minimum(lv,1)[:,None]
mix[-int(.8*SR):]*=np.linspace(1,0,int(.8*SR))[:,None];mix*=.68/np.abs(mix).max()
wavfile.write(sys.argv[1] if len(sys.argv)>1 else 'song.wav',SR,(mix*32767).astype(np.int16))
f=lambda x:20*np.log10(np.sqrt((x**2).mean())+1e-9)
for n,a,b in(('intro',0,4),('verse',4,12),('build',12,14),('cutin',14,16),('chorus',16,32),('boss',32,40),('chorus2',40,56),('outro',56,59)):
    s=slice(int(a*BAR*SR),int(b*BAR*SR));m=mix[s].mean(1);F=np.abs(np.fft.rfft(m*np.hanning(len(m))))**2;q=np.fft.rfftfreq(len(m),1/SR);p=lambda l,h:10*np.log10(F[(q>=l)&(q<h)].sum()/F.sum()+1e-9)
    print(f'{n:8s} rms {f(mix[s]):6.1f} | <120 {p(20,120):5.1f} 120-500 {p(120,500):5.1f} .5-2k {p(500,2000):5.1f} 2-6k {p(2000,6000):5.1f} >6k {p(6000,20000):5.1f} | buses '+' '.join(k+f'{f(bus[k][s]*G[k]):.0f}' for k in bus))
