from v2run import *
from scipy import ndimage as ndi
def hi_cls(veined,nw,nh):
    """classes of source at arbitrary resample size"""
    ds=lambda x:np.array(Image.fromarray(x.astype(np.float32),'F').resize((nw,nh),Image.BOX))
    A=ds(a);Wc=ds(wh0.astype(float));Dk=ds(dark0.astype(float))
    cov=A>.5;cls=np.zeros((nh,nw),np.uint8);cls[cov]=2
    r=Dk/np.maximum(A,1e-3)
    if veined:
        cls[cov&(r>.40)]=5;cls[cov&(r>.60)]=6
    wm=cov&(Wc/np.maximum(A,1e-3)>.30)
    hl=ndi.binary_dilation(wm,structure=ndi.generate_binary_structure(2,1))&cov&~wm
    cls[hl]=3;cls[wm]=1;return cls
def render_unclipped(veined,sx,sy,ox,oy,ax=AXIS,shift_y=0):
    """sample source at sx,sy : map source (x,y) -> (ox+x*sx, oy+(y-ax)*sy)"""
    return None
_cc={}
def build(veined,sx,sy,ox,oy):
    nw=int(round(W*sx));nh=int(round(H*sy))
    k=(veined,nw,nh)
    if k not in _cc: _cc[k]=hi_cls(veined,nw,nh)
    cls=_cc[k]
    y0=int(round(oy-AXIS*sy));x0=ox
    full=np.zeros((96,128),np.uint8)
    sx0=max(0,-x0);sy0=max(0,-y0);dx0=max(0,x0);dy0=max(0,y0)
    ww=min(nw-sx0,128-dx0);hh=min(nh-sy0,96-dy0)
    full[dy0:dy0+hh,dx0:dx0+ww]=cls[sy0:sy0+hh,sx0:sx0+ww]
    return full
