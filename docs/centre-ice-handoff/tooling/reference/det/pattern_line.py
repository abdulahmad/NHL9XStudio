import sys; sys.path.insert(0,"/workspace/tor-leaf/dal")
from det_pal import hue_dist
"""Continue the actual in-game patterned red line (base128.png, period 24 = 3 tiles, template x 40..63) across the whole
centre line, including the two 8-px gaps in the base (x 32-39, 88-95). In the hollow interior (rows 47-48) grey becomes ice."""
import numpy as np
ROWS=list(range(45,51)); HOLLOW=(47,48)
ICE=(144,255,255)
def template(base):
    return base[45:51,40:64].copy()
def is_grey(c):
    c=tuple(int(v) for v in c); return c[0]==c[1]==c[2] and 40<c[0]<240
def continued(base,colour_map=None,hollow_ice=True):
    T=template(base); out=np.zeros((6,128,3),np.uint8)
    for x in range(128): out[:,x]=T[:,(x-40)%24]
    if hollow_ice:
        for y in HOLLOW:
            for x in range(128):
                if is_grey(out[y-45,x]): out[y-45,x]=ICE
    if colour_map:
        for i in range(6):
            for x in range(128):
                c=tuple(int(v) for v in out[i,x])
                if c in colour_map: out[i,x]=colour_map[c]
    return out
def palette_map(pal):
    """map the base line's colours to the tile palette: keep if present, else nearest hue-aware slot (skipping slot 0)"""
    pal=[tuple(int(v) for v in c) for c in pal]
    m={}
    for c in [(255,144,144),(206,87,116),(206,172,172),(206,206,206),(255,255,255),(206,255,255)]:
        if c in pal: continue
        best=None
        for s,q in enumerate(pal):
            if s==0: continue
            d=hue_dist(c,q)
            if best is None or d<best[0]: best=(d,q)
        m[c]=best[1]
    return m
