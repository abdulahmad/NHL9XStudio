import numpy as np, json
from PIL import Image
from scipy import ndimage as ndi
from common import *
from mask_abdul import detect,pixmask
G,_=detect(); MASK=pixmask(G)
base=np.array(Image.open('/workspace/tor-leaf/base128.png').convert('RGB'))
RINGC=[(116,144,206),(144,172,255),(144,206,255)]
RING=np.zeros((96,128),bool)
for c in RINGC: RING|=(base==c).all(-1)
rgb=np.load('/workspace/tor-leaf/rot_rgb.npy');a=np.load('/workspace/tor-leaf/rot_a.npy');H,W=a.shape
wh0=(rgb.min(-1)>200)&(a>.5)
lum=rgb@np.array([.299,.587,.114])
dark0=(lum<40)&(a>.5)&~wh0
AXIS=196.0
def classes(s,thr=.30,veinthr=None,halo=True):
    nw,nh=int(round(W*s)),int(round(H*s))
    ds=lambda x:np.array(Image.fromarray(x.astype(np.float32),'F').resize((nw,nh),Image.BOX))
    A=ds(a);Wc=ds(wh0.astype(float));Dk=ds(dark0.astype(float))
    cov=A>.5;cls=np.zeros((nh,nw),np.uint8);cls[cov]=2
    wm=cov&(Wc/np.maximum(A,1e-3)>thr)
    hl=ndi.binary_dilation(wm,structure=ndi.generate_binary_structure(2,1))&cov&~wm
    if veinthr is not None:
        cls[cov&(Dk/np.maximum(A,1e-3)>veinthr)]=5    # vein shade
    if halo: cls[hl]=3
    cls[wm]=1
    return cls
def place(cls,s,ox,oy):
    nh,nw=cls.shape;full=np.zeros((96,128),np.uint8)
    y0=int(round(oy-AXIS*s))
    if y0<0 or ox<0 or y0+nh>96 or ox+nw>128: return None
    full[y0:y0+nh,ox:ox+nw]=cls;return full
