# Recordings behind Cheese. All are CC0:
#   0098.wav  https://bigsoundbank.com/small-mewing-of-a-cat-s0098.html (Elix, four calls)
#   1010.wav  https://bigsoundbank.com/cat-purring-3-s1010.html
#   0353.wav  https://bigsoundbank.com/mouth-noises-2-s0353.html
#   865417.mp3  https://freesound.org/people/Valerie-Vivegnis/sounds/865417/
#   Save https://cdn.freesound.org/previews/865/865417_15375955-hq.mp3 as 865417.mp3.
#   crunch.2.ogg, crunch.3.ogg  https://opengameart.org/content/7-eating-crunches
#   pip install numpy scipy
#   python3 tools/cat.py <folder with all of them>
import json,subprocess,sys,numpy as np
from pathlib import Path
from scipy.signal import butter,sosfilt
R=44100
def load(name):return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',sys.argv[1]+'/'+name,'-ac','1','-ar',str(R),'-f','f32le','-'],capture_output=True,check=True).stdout,np.float32).astype(float)
def save(x,name,rate):subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(R),'-ac','1','-i','-','-c:a','libmp3lame','-b:a',rate,'-map_metadata','-1','-id3v2_version','0','static/assets/'+name],input=x.astype(np.float32).tobytes(),check=True)
def loud(x,w=.02):w=int(w*R);return np.sqrt(np.convolve(x**2,np.ones(w)/w,'same')).max()
high=lambda x,f:sosfilt(butter(2,f,'high',fs=R,output='sos'),x)

def fade(x, attack, release):
    a, b = round(attack*R), round(release*R)
    x[:a] *= np.linspace(0, 1, a)
    x[-b:] *= np.linspace(1, 0, b)
    return x

# Keep the original greeting first. One download, with room for MP3 padding
# between calls. Web Audio takes the offset and duration in buffer seconds.
def calls():
    recording = high(load('0098.wav'), 220)
    cuts = {'hello': (1.01, 1.82), 'cheer': (.055, .735),
            'ask': (2.115, 2.695), 'hey': (3.17, 3.86)}
    gap = np.zeros(round(.10*R))
    clips, index = [], {}
    offset = 0
    for name, (start, end) in cuts.items():
        clip = recording[round(start*R):round(end*R)].copy()
        fade(clip, .012, .07)
        clips.extend((clip * min(.24/loud(clip), .9/max(abs(clip))), gap))
        index[name] = [round(offset/R, 4), round(len(clip)/R + .05, 4)]
        offset += len(clip) + len(gap)
    save(np.concatenate(clips), 'cheese-meow.mp3', '56k')
    Path('src/meows.json').write_text(json.dumps(index, indent=2) + '\n')

calls()

# A purr that goes round: whole breaths, joined where both ends beat together.
# Most of it lies below what a phone can play, so the rest is lifted a little.
x=high(load('1010.wav'),60);x=x+.8*high(x,220)
s,f=int(10*R),int(.3*R);head=x[s:s+f]
fit=lambda n:np.dot(head,x[s+n:s+n+f])/np.linalg.norm(x[s+n:s+n+f])
n=max(range(int(4.2*R),int(6.2*R),8),key=fit);n=max(range(n-8,n+9),key=fit)
k=np.linspace(0,1,f);loop=x[s:s+n].copy();loop[:f]=head*np.sqrt(k)+x[s+n:s+n+f]*np.sqrt(1-k)
pad=int(.3*R);loop*=.17/loud(loop)
print('ROUND in src/voice.mjs: %.4f s, join %.2f'%(n/R,fit(n)/np.linalg.norm(head)))
save(np.r_[loop[-pad:],loop,loop[:pad]],'cheese-purr.mp3','64k')

# Meals, one after the other in one file. BITES in src/voice.mjs says where.
def fast(name,speed):return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',sys.argv[1]+'/'+name,'-ac','1','-ar',str(R),'-af','highpass=f=110,asetrate=%d,aresample=%d'%(R*speed,R),'-f','f32le','-'],capture_output=True,check=True).stdout,np.float32).astype(float)
def env(x,w=.012):w=int(w*R);return np.sqrt(np.convolve(x**2,np.ones(w)/w,'same'))
def level(x):return x*min(.2/env(x,.03).max(),.9/abs(x).max())
munch=fast('0353.wav',1.25)[int(.04*R):int(1.64*R)]
a,b=int(.008*R),int(.12*R);munch[:a]*=np.linspace(0,1,a);munch[-b:]*=np.linspace(1,0,b)
crunch=np.zeros(int(.75*R))
for i,name in enumerate(('crunch.2.ogg','crunch.3.ogg')):
    x=fast(name,1.2);t=np.where(env(x)>env(x).max()*.12)[0];x=x[max(0,t[0]-int(.01*R)):t[-1]+int(.06*R)]
    k=int(i*.42*R);x=x[:len(crunch)-k];crunch[k:k+len(x)]+=x/env(x,.03).max()*(1-.12*i)
# Four natural tongue strokes in one continuous wet-food take.
lick = high(load('865417.mp3'), 180)[round(3.17*R):round(5.22*R)]
fade(lick, .025, .10)
meals=np.zeros(int(5.3*R))
for at,x in((.1,munch),(1.9,crunch),(2.9,lick)):k=int(at*R);meals[k:k+len(x)]=level(x)
save(meals,'cheese-eats.mp3','80k')
