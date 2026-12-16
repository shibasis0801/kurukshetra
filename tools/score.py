"""Render original music, notated by beat. The game ships the mixes, never a sampler."""
from pathlib import Path
import numpy as np
import subprocess, sys, urllib.parse
root = Path('review/orchestra')
root.mkdir(exist_ok=True,parents=True)
url = "https://raw.githubusercontent.com/sgossner/VSCO-2-CE/440300901dfe9275fd84e0b7763af1f8443ae62e/"
# VSCO2 Community Edition. CC0. Pinned sources and sample credits in the game.
parts = [
 ("reed", "Woodwinds/Flute/susvib/LDFlute_susvib_{}_v1_1.wav", "C3 E3 A3 C4"),
 ("bow", "Strings/Solo Violin/Arco Vib/LLVln_ArcoVib_{}_p.wav", "G3 C4 E4 A4"),
 ("pluck", "Strings/Harp/KSHarp_{}_mf.wav", "A2 E3 G3 D4 A4"),
 ("bass", "Strings/Cello Section/susvib/susvib_{}_v1_1.wav", "C1 G1 D2 A2"),
]
sr=32000
rand=np.random.default_rng(18)
def decode(file):
    return np.frombuffer(subprocess.check_output(['ffmpeg','-loglevel','error','-threads','1','-i',str(file),'-ac','1','-ar',str(sr),'-f','f32le','-']),'<f4')
bank={}
for inst,path,notes in parts:
    for n in notes.split():
        file=root/(inst+'_'+n+'.wav')
        if not file.exists():
            src=url+urllib.parse.quote(path.format(n))
            if subprocess.call(['curl','-fsSL','--retry','1','--max-time','25',src,'-o',str(file)]):
                continue
        x=decode(file)
        start=max(0,int(np.argmax(abs(x)>.032*abs(x).max()))-420)
        x=x[start:start+sr*6]
        key=(int(n[1])+1+(inst not in ['pluck','bow']))*12+'C D EF G A B'.index(n[0])
        bank.setdefault(inst,{})[key]=x/max(1e-8,np.sqrt((x[:sr]**2).mean()))
        print(inst,n,len(x),flush=True)
    assert inst in bank,inst
if '--fetch' in sys.argv:
    sys.exit(0)


def write(name,x):
    # Small headroom for transcoding. Limit gain on transient-heavy effects.
    n=1 if x.ndim==1 else x.shape[1]
    y=np.tanh(x/np.percentile(np.abs(x),99.98)*1.12)*.815
    subprocess.run(['ffmpeg','-v','error','-y','-threads','1','-f','f32le','-ar',str(sr),'-ac',str(n),'-i','-','-c:a','libopus','-b:a','96k' if n==2 else '72k','-vn','public/audio/'+name+'.webm'],input=y.astype('<f4').tobytes(),check=True)

def shape(d):
    return np.arange(round(d*sr))/sr

def damp(t,attack,release):
    return np.minimum(1,t/attack)*np.clip((t[-1]-t)/release,0,1)

def modes(t,freqs,decay):
    x=np.zeros(len(t))
    for j,hz in enumerate(freqs):
        x+=np.sin(np.pi*2*hz*t+rand.uniform(-.4,.4))*np.exp(-t*decay*(1+.31*j))/(1+.41*j)
    return x

def wash(t,smooth):
    x=np.cumsum(rand.normal(size=len(t)))
    return (x-np.roll(x,smooth))/smooth**.5

def block(inst,key,seconds):
    notes=bank[inst]
    choice=min(notes,key=lambda x:abs(x-key))
    src=notes[choice]
    t=shape(seconds)
    step=2**((key-choice)/12)
    x=np.interp(t*sr*step,np.arange(len(src)),src,right=0)
    return x*damp(t,.004 if inst=='pluck' else .083,min(.47,seconds*.38))

def add(track,x,at,level,pan=0):
    i=round(at*sr)%len(track)
    x=x[:,None]*level*np.array([[np.sqrt(1-pan),np.sqrt(1+pan)]])
    count=min(len(x),len(track)-i)
    track[i:i+count]+=x[:count]
    if count<len(x):
        track[:len(x)-count]+=x[count:]

def beat(low):
    t=shape(.64)
    pitch=(68 if low else 137)*t+(3.87 if low else 5.16)*(1-np.exp(-t*67))
    return (np.sin(np.pi*2*pitch)*np.exp(-t*9)+.52*modes(t,[186,239,311,636],16)+wash(t,4)*np.exp(-t*58)*.38)*damp(t,.002,.09)

# Each act has its own orchestration and a phase-locked percussion stem.
for act,name in enumerate(['morning','moon','ashes']):
    unit=[.36,.398,.453][act]
    bed=np.zeros((round(sr*unit*96),2))
    pulse=np.zeros_like(bed)
    rootkey=[38,35,36][act]
    for bar,chord in enumerate([[0,0,7,5,0,3,5,7,0,7,5,3,5,3,7,0],[0,1,0,5,7,3,0,0,7,8,5,3,1,5,1,0],[0,0,5,0,3,0,7,5,0,3,5,0,7,3,5,0]][act]):
        x=bar*unit*6
        k=rootkey+chord
        add(bed,block('bass',k,unit*6.8),x,.39,-.23)
        if bar%4 in (0,2):
            add(bed,block('bow',rootkey+19,unit*10.2),x+.138,.107,.43)
        for j,note in enumerate([0,7,12,7,15,12]):
            if act==2 and j not in (0,3) or act==1 and j%3==2:continue
            add(bed,block('pluck',k+12+note,unit*4.73),x+j*unit+rand.uniform(0,.014),.31 if j%3==0 else .18,.17*(-1)**j)
        if bar%4 in (1,2,3):
            phrase=[[7,12,15,14,12,7,5,7,0],[12,13,7,8,7,5,3,1,0],[7,5,3,5,7,0,3,2,0]][act]
            for j in range(3):
                if act==2 and j==1:continue
                note=phrase[(bar%4-1)*3+j]
                add(bed,block('reed' if bar<8 or act==2 else 'bow',rootkey+24+note,unit*[2.47,1.29,3.38][j]),x+[0,2,3][j]*unit,.165 if act==2 else .269,-.33)
        for j in ([0,2.5,3,5] if bar%4!=3 else [0,1,1.5,3,4,4.5,5,5.5]):
            if act==2 and j%3:continue
            add(pulse,beat(j%3==0),x+j*unit+rand.uniform(-.013,.013),1 if j==0 else .44 if j==3 else .24,rand.uniform(-.41,.41))
    for delay,vol in [(.073,.15),(.169,.099),(.309,.075),(.447,.04)]:
        bed+=np.roll(bed[:,::-1],round(delay*sr),axis=0)*vol
    write(name,bed)
    write(name+'-pulse',pulse)

# Short mono events in fixed two-second slots reduce network and decoder work.
timber=decode('review/acq/483355.mp3')
timber=timber/max(abs(timber))
i=max(0,np.argmax(abs(timber))-int(sr*.016))
t=shape(1.96)
p=np.pad(timber[i:i+len(t)],(0,max(0,len(t)-len(timber[i:]))))
dust=wash(t,14)
steel=modes(t,[855,1487,2742,3967,5680,6564],4.2)
crack=p*.75+dust*np.exp(-t*56)*.19
swoosh=(wash(t,6)-.32*wash(t,31))*np.exp(-((t-.147)/.073)**2)
breath=wash(t,38)*(.47*np.exp(-((t-.29)/.15)**2)+np.exp(-((t-1.14)/.39)**2))
call=np.cumsum(2*np.pi/sr*(291+226*np.sin(np.minimum(1,t/.88)*np.pi)+19*np.sin(47*t)))
trumpet=sum(np.sin(call*i)/i**.72 for i in range(1,10))*np.exp(-((t-.5)/.355)**2)
slots=[swoosh,crack+steel*.37,crack+modes(t,[219,328,625,898,1651],8)*.41,
       steel*.78+np.roll(steel,683)*.31,crack+.61*modes(t,[59,83,189],9),
       dust*np.exp(-t*23)*.74+.54*modes(t,[196,389,793,1324],11),
       .25*wash(t,11)*np.exp(-((t-.18)/.13)**2)+.23*crack,
       breath, trumpet+.076*breath, .34*crack+.15*swoosh,
       np.pad(beat(True),(0,len(t)-len(beat(True)))),.43*p+.12*steel]
out=[]
for x in slots:
    x=x*damp(t,.001,.14)
    out.append(np.pad(x/max(.01,np.max(abs(x))),(0,2*sr-len(t))))
write('foley',np.concatenate(out))
crowd=decode('review/acq/552692.mp3')
c=np.zeros((sr*12,2))
for i in range(7):
    start=int(rand.uniform(0,max(1,len(crowd)-sr*16)))
    a=np.interp(np.arange(len(c))*rand.uniform(.684,1.15),np.arange(len(crowd)-start),crowd[start:])
    add(c,a*damp(shape(12),.31,.42),rand.uniform(0,12),.22,rand.uniform(-.82,.82))
write('host',c)
