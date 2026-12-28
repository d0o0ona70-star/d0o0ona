# Original score + sound design, synthesised from scratch (100 BPM, 12 bars).
import numpy as np, wave
SR=44100; B=.6; T=28.8; N=int(T*SR); rng=np.random.default_rng(3)
L=np.zeros(N+SR*4); Rr=np.zeros(N+SR*4); SL=np.zeros_like(L); SR_=np.zeros_like(L)
hz=lambda m:440*2**((m-69)/12)
def put(x,t,g=1,pan=0,wet=.3):
    i=int(t*SR); x=x[:max(0,len(L)-i)]; n=len(x)
    a=g*np.sqrt((1-pan)/2)*1.41; b=g*np.sqrt((1+pan)/2)*1.41
    L[i:i+n]+=x*a; Rr[i:i+n]+=x*b; SL[i:i+n]+=x*a*wet; SR_[i:i+n]+=x*b*wet
def lp(x,fc):  # FFT low-pass, smooth
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); return np.fft.irfft(X/np.sqrt(1+(f/fc)**6),len(x))
def bp(x,a,b):
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR)+1e-3; return np.fft.irfft(X/np.sqrt(1+(f/b)**6)/np.sqrt(1+(a/f)**6),len(x))
def pluck(m,d=1.8,br=.5):  # qanun-like double-course string
    out=0
    for det in (-.04,.05):
        p=SR/hz(m+det); P=int(p); buf=lp(rng.uniform(-1,1,P),2500+5000*br); n=int(d*SR); y=np.empty(n)
        for i in range(0,n,P):
            k=min(P,n-i); y[i:i+k]=buf[:k]; buf=.5*(buf+np.roll(buf,1))*.997
        out=out+y
    t=np.arange(len(out))/SR; return out*np.minimum(1,t/.002)*np.minimum(1,(d-t)/.1)*.5
def pad(ms,d,fc=900):
    t=np.arange(int(d*SR))/SR; x=0
    for m in ms:
        for det in (-.07,.0,.08): x=x+sum(np.sin(2*np.pi*hz(m+det)*k*t+rng.random()*6)/k for k in range(1,7))
    e=np.minimum(1,t/.7)*np.minimum(1,(d-t)/.9); return lp(x,fc)*e/len(ms)/3
def kick(d=.4): t=np.arange(int(d*SR))/SR; return np.sin(2*np.pi*(48*t+ 90*.035*(1-np.exp(-t/.035))))*np.exp(-t/.12)
def bass(m,d): t=np.arange(int(d*SR))/SR; return (np.sin(2*np.pi*hz(m)*t)+.3*np.sin(4*np.pi*hz(m)*t))*np.minimum(1,t/.01)*np.exp(-t/(d*.6))*np.minimum(1,(d-t)/.05)
def noise(d,a,b): return bp(rng.normal(0,1,int(d*SR)),a,b)
def whoosh(d=.6,a=300,b=3000): n=noise(d,a,b); u=np.linspace(0,1,len(n)); return n*np.sin(np.pi*u**1.6)**2
def thud(f=70): t=np.arange(int(.35*SR))/SR; k=noise(.35,500,2600)*np.exp(-t/.012); return np.sin(2*np.pi*f*t*(1+.5*np.exp(-t/.02)))*np.exp(-t/.07)+.9*k
def bell(m,d=2.5): t=np.arange(int(d*SR))/SR; return sum(a*np.sin(2*np.pi*hz(m)*r*t)*np.exp(-t*s) for r,a,s in[(1,1,1.6),(2.01,.4,3),(3.98,.2,6)])*np.minimum(1,t/.004)
# harmony: D minor colour, resolves warm at night
ch=[(38,[62,65,69,72]),(38,[62,65,69,76]),(34,[62,65,70,74]),(36,[60,64,67,74]),(38,[62,65,69,72]),(34,[62,65,70,72]),(41,[60,65,69,72]),(36,[60,64,67,72]),(34,[62,65,70,74]),(36,[60,64,67,76]),(38,[62,65,69,74]),(38,[62,66,69,74])]
for b,(r,c) in enumerate(ch):
    t0=b*4*B; put(pad([r+12]+c,4*B+1,700 if b<2 else 1100),t0,.55,0,.5)
    pat=[0,2,1,3,2,1,3,2]
    for k in range(8):
        if b==0 and k<4 or b==11 and k>3: continue
        if b<2 and k%2: continue
        put(pluck(c[pat[k]]+12*(k in(3,6)),1.8,.35+.4*(b in(2,3,8,9))),t0+k*B/2+rng.uniform(0,.006),.34*(1 if k%4==0 else .72),(-1)**k*.35,.45)
    if 2<=b<=9 and b not in(5,):
        for k in range(4): put(kick(),t0+k*B,.5 if k%2==0 else .3,0,.05)
        for s,g in((.5,.5),(1.5,.8),(2.5,.5),(3,1),(3.5,.6)): put(noise(.09,2500,9000)*np.exp(-np.arange(int(.09*SR))/SR/.02),t0+s*B,.10*g,.25,.2)
    if b>=2 and b<11:
        put(bass(r,1.1),t0,.5,0,.05); put(bass(r,.5),t0+2.5*B,.33,0,.05)
# melody over the reveal of the lights
for t,m in[(19.8,81),(20.4,77),(20.7,76),(21.0,74),(21.6,76),(22.2,79),(22.8,77),(23.1,76),(23.4,72),(24.3,74),(24.9,77),(25.5,81),(26.4,86)]: put(pluck(m,2.4,.8),t,.42,.1,.7)
# sound design, synced to scene.js
def scratch(d): n=noise(d,1800,6000); u=np.arange(len(n))/SR; return n*(.5+.5*np.sin(2*np.pi*7*u))*np.minimum(1,u/.1)*np.minimum(1,(d-u)/.15)
put(scratch(2.2),.2,.07,-.2,.2); put(scratch(1.8),2.3,.045,.3,.2)
put(whoosh(.8,120,900),4.45,.22)
for i,t in enumerate([4.8,4.95,5.1,5.2]): put(noise(.35,200,1200)*np.exp(-np.arange(int(.35*SR))/SR/.1),t,.12,(-1)**i*.4)
for t,f,g in[(6.0,58,.7),(6.6,64,.45),(6.75,75,.3),(6.9,75,.3),(7.05,75,.3),(7.2,55,.75),(7.8,60,.6)]: put(thud(f),t,g*.55,0,.25)
for i in range(17): put(bell(86+[0,3,5,7,10][i%5],.3),8.03+i*.03,.028,-.4+i*.05,.5)
for i,d in enumerate([.2,.28,.36,.42,.5,.55]): put(thud(180+30*i),8.05+d+.1,.13,(-1)**i*.5,.3)
for t in(9.6,16.8,19.2): put(whoosh(.55),t-.38,.2)
put(whoosh(1.4,150,1400),12.1,.2)
for i in range(5): put(bell([74,77,81,84,86][i],1.8),13.8+i*.45,.12,-.4+.2*i,.6)
for i in range(6): put(noise(.02,1500,6000),19.8+i*.3,.35,-.3+.12*i,.3)
put(bell(62,4),19.8,.16,0,.8); put(kick(.9),19.8,.5,0,.4); put(whoosh(1.1,200,2200),23.5,.2); put(kick(.9),24.6,.45,0,.4); put(bell(74,4),24.6,.13,0,.9)
# reverb
M=int(2.2*SR); tt=np.arange(M)/SR
def rev(x):
    ir=lp(rng.normal(0,1,M),4500)*np.exp(-tt/.5); ir[:int(.012*SR)]=0; ir/=np.sqrt((ir**2).sum()); n=1<<int(np.ceil(np.log2(len(x)+M))); return np.fft.irfft(np.fft.rfft(x,n)*np.fft.rfft(ir,n),n)[:len(x)]
o=np.stack([L+rev(SL)*.7,Rr+rev(SR_)*.7],1)[:N]
o*=np.minimum(1,(T-np.arange(N)/SR)/1.3).clip(0)[:,None]; o=np.tanh(o/np.percentile(abs(o),99.9)*.95)*.89
w=wave.open('build/audio.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((o*32767).astype('<i2').tobytes())
