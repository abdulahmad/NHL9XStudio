import sys; sys.path.insert(0,'/workspace/tor-leaf/det'); sys.path.insert(0,'/workspace/tor-leaf/det/patterned')
import pickle, numpy as np
import det_build as B
R=pickle.load(open('/workspace/tor-leaf/det/det_results.pkl','rb'))
WHITE_SRC=(245,245,245)
P_TRUE={'team':0.1241*96,'rink':0.1241*86}
def dash_mask(x0,x1,period,duty=0.491,phase=0.0):
    """True where the middle rows are a WHITE dash. phase = offset (px) of the pattern; centred on x=64"""
    xs=np.arange(128)+0.5
    u=((xs-64)/period+phase)%1.0
    m=(u<duty)
    m[:x0]=False; m[x1:]=False
    return m
RED_MID={'team':(172,116,116),'rink':(206,87,116)}
def red_for(W,mode=None):
    if mode is None: mode='rink' if W is B.RINKW else 'team'
    want=RED_MID[mode]
    cols=B.cols(W); s=min(i for i,c in enumerate(cols) if c==want)
    return cols[s]
def white_for(pal_cols,W):
    d,s,q=B.nearest_slot(W,(255,255,255)); return s,q
def apply(out,mode,period,duty=0.491,phase=0.0,W=None):
    out=out.copy()
    if mode=='team': x0,x1=16,112
    else:
        xs=np.where(B.M[47])[0]; x0,x1=xs[0],xs[-1]+1
    m=dash_mask(x0,x1,period,duty,phase)
    s,q=white_for(None,W)
    red=red_for(W,mode)
    inx=np.zeros(128,bool); inx[x0:x1]=True
    for y in (47,48):
        out[y,inx]=red; out[y,m]=q
    return out,m,(s,q),red
def count(out,r):
    return B.analyse(out,set(r['a']['keep']),r['fl'])
def line_tiles(out,mode):
    keys=set()
    for ty in (5,6):
        for tx in range(16):
            t=out[ty*8:ty*8+8,tx*8:tx*8+8]
            if (t!=B.base[ty*8:ty*8+8,tx*8:tx*8+8]).any():
                keys.add(min(t.tobytes(),t[::-1].tobytes(),t[:,::-1].tobytes(),t[::-1,::-1].tobytes()))
    return len(keys)
