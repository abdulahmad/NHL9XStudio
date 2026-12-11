import numpy as np
def ring_cov(n=8,outer=(48,38),inner=(46,36)):
    ys=(np.arange(96*n)+.5)/n-48; xs=(np.arange(128*n)+.5)/n-64
    X,Y=np.meshgrid(xs,ys)
    m=((X/outer[0])**2+(Y/outer[1])**2<=1)&~((X/inner[0])**2+(Y/inner[1])**2<1)
    return m.reshape(96,n,128,n).mean((1,3))
def s2l_(c):
    c=np.asarray(c,float)/255.; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def l2s_(l):
    l=np.clip(l,0,1); return np.where(l<=.0031308,l*12.92,1.055*l**(1/2.4)-.055)*255
def oklab(c):
    l=s2l_(c); M1=np.array([[.4122214708,.5363325363,.0514459929],[.2119034982,.6806995451,.1073969566],[.0883024619,.2817188376,.6299787005]])
    lms=np.cbrt(l@M1.T); M2=np.array([[.2104542553,.7936177850,-.0040720468],[1.9779984951,-2.4285922050,.4505937099],[.0259040371,.7827717662,-.8086757660]])
    return lms@M2.T
def blend(a,b,t):
    return l2s_((1-t)*s2l_(a)+t*s2l_(b))
def aa_pixel(under,circ,pal,cov):
    """pick in-palette colour for coverage cov of circ over under; candidates are palette colours near the under->circ path"""
    if cov>=0.9: return circ
    tgt=blend(under,circ,cov)
    cand=[tuple(int(v) for v in c) for c in pal]
    cand+= [tuple(int(v) for v in under),tuple(int(v) for v in circ)]
    cand=sorted(set(cand))
    A=oklab(np.array(under,float)); Bc=oklab(np.array(circ,float)); T=oklab(tgt)
    seg=Bc-A; sl=float((seg*seg).sum())
    best=None
    for c in cand:
        o=oklab(np.array(c,float))
        t=float(np.clip(((o-A)*seg).sum()/sl,0,1)) if sl>0 else 0
        dseg=float(np.sqrt((((A+t*seg)-o)**2).sum()))
        if dseg>0.10: continue            # must lie near the under->circle path (a real intermediate shade)
        d=float(np.sqrt(((o-T)**2).sum()))
        if best is None or d<best[0]: best=(d,c)
    return np.array(best[1],np.uint8)
