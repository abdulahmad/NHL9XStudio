import sys; sys.path.insert(0,'/workspace/tor-leaf/chi'); sys.path.insert(0,'/workspace/tor-leaf/aa')
import numpy as np, csv
from chi_pal import *            # lib15 world: rgbw, RINKW, base, M, RING ...
from aa_lib import oklab
JER={}
for r in csv.reader(open(__import__('os').environ.get('JERSEY_CSV','/workspace/tor-leaf/native/studio-main/leagues/current/colours.csv'))):
    if r and r[0]=='NYR' and r[1] in ('home','away','alt1','alt2','alt3'): JER[r[1]]=words(r[2])
def cols(W): return [tuple(int(v) for v in rgbw(w)) for w in W]
def lch(c):
    o=oklab(np.array(c,float)); return o[0],np.hypot(o[1],o[2]),np.degrees(np.arctan2(o[2],o[1]))%360
def hdiff(a,b): d=abs(a-b)%360; return min(d,360-d)
def hue_dist(c1,c2):
    """hue-aware distance: OKLab dE plus a penalty for hue angle scaled by the smaller chroma"""
    o1=oklab(np.array(c1,float)); o2=oklab(np.array(c2,float)); dE=float(np.sqrt(((o1-o2)**2).sum()))
    L1,C1,h1=lch(c1); L2,C2,h2=lch(c2); pen=0.9*min(C1,C2)*np.radians(hdiff(h1,h2))
    return dE+pen
def nearest_slot(W,c,exclude=(0,)):
    best=None
    for s,q in enumerate(cols(W)):
        if s in exclude: continue
        d=hue_dist(c,q)
        if lch(c)[1]<0.03: d+=6.0*max(0.0,lch(q)[1]-0.02)      # a neutral source stays neutral (NYR ring / B are dark grey)
        if best is None or d<best[0]: best=(d,s,q)
    return best
if __name__=='__main__':
    print(RINKW and cols(RINKW))
    for j,W in JER.items(): print(j,cols(W))
    for name,c in (('ring blue',(99,124,217)),('logo crimson',(200,48,64)),('logo grey',(64,64,64)),('text grey',(78,78,78)),('text orange',(238,145,84)),('logo pink',(240,208,208))):
        print(name)
        for j,W in list(JER.items())+[('rink',RINKW)]:
            d,s,q=nearest_slot(W,c); L,C,h=lch(c); L2,C2,h2=lch(q)
            print('   ',j,'slot',s,q,'dist',round(d,3),'hue diff',round(hdiff(h,h2)) if C>.03 and C2>.03 else '-')
