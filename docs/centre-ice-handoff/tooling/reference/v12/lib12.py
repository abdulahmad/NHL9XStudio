import sys, io, contextlib
sys.path.insert(0,'/workspace/tor-leaf'); sys.path.insert(0,'/workspace/tor-leaf/v10')
with contextlib.redirect_stdout(io.StringIO()):
    import v9lib as v9
from v9lib import base,M,RING,GIDX,DOT,line_rgb,col,PAL,w2rgb,rgb2w,grid_overlay,crest,G,font,Image,ImageDraw,np,render
import struct
from scipy import ndimage as ndi
LEV=np.array([0,52,87,116,144,172,206,255])
ICE=np.array([144,255,255],np.uint8)
def words(s): return [int(t,16) for t in s.split()]
HOMEW=words(PAL['home'])
CROWDW=words('0EE8 0CCC 0888 0444 0222 008C 006A 0000 0822 0600 0042 0020 004A 0006 066A 0246')
jim=open('/workspace/nhl94-doc/Extracted/NHL94/Graphics/IceRink94.map.jim','rb').read()
RINKW=list(struct.unpack('>16H',jim[0x38ca:0x38ca+32]))
def rgbw(w): return np.array(w2rgb(w),np.uint8)
def is_grey_excl(c): return c[0]==c[1]==c[2] and 52<c[0]<255
def pal_slots(W,line):
    """usable non-ice slots of a line: no skin/unused (home only), no neutral grey (>52,<255)"""
    out=[]
    for s in range(1,16):
        c=tuple(int(x) for x in rgbw(W[s]))
        if line=='home' and s in (6,7,14,15): continue
        if is_grey_excl(c): continue
        if any(tuple(int(x) for x in rgbw(W[t]))==c for t in out): continue
        out.append(s)
    return out
LINES={'home':(2,HOMEW),'crowd':(1,CROWDW),'rink':(0,RINKW)}
# restricted palettes used by methods 1,3-7: leaf = home line, text = rink red family
LEAF_SLOTS=[1,2,3,4,5,10,13]
TEXT_SLOTS=[8,9,10]
# ---- colour maths
def s2l(c):
    c=np.asarray(c,float)/255; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def l2s(l):
    l=np.clip(l,0,1); return np.where(l<=.0031308,l*12.92,1.055*np.power(l,1/2.4)-.055)*255
def lin2lab(l):
    l=np.asarray(l,float)
    r,g,b=l[...,0],l[...,1],l[...,2]
    L_=.4122214708*r+.5363325363*g+.0514459929*b
    M_=.2119034982*r+.6806995451*g+.1073969566*b
    S_=.0883024619*r+.2817188376*g+.6299787005*b
    l_,m_,s_=np.cbrt(L_),np.cbrt(M_),np.cbrt(S_)
    return np.stack([.2104542553*l_+.7936177850*m_-.0040720468*s_,
                     1.9779984951*l_-2.4285922050*m_+.4505937099*s_,
                     .0259040371*l_+.7827717662*m_-.8086757660*s_],-1)
def s2lab(c): return lin2lab(s2l(c))
def nearest(palrgb,target_srgb):
    pl=s2lab(np.asarray(palrgb,float)); t=s2lab(target_srgb)
    d=((t[...,None,:]-pl)**2).sum(-1); return d.argmin(-1),d
def snap_levels(c): 
    c=np.asarray(c,float); return LEV[np.abs(c[...,None]-LEV).argmin(-1)].astype(np.uint8)
ICE_LIN=s2l(ICE)
# ---- sources
rot_rgb=np.load('/workspace/tor-leaf/rot_rgb.npy'); rot_a=np.load('/workspace/tor-leaf/rot_a.npy')
I='/workspace/centre-ice-diag/studio/leagues/current/art/ice/'
big=np.array(Image.open(I+'big/text/TOR.png').convert('RGBA')).astype(float)
txt_small=np.array(Image.open(I+'text/TOR.png').convert('RGBA')).astype(float)
def samples(kind,n=8):
    """oversampled (n per px) premult-linear colour, alpha (bilinear) and nearest-sample srgb+alpha, canvas 96x128"""
    from scipy.ndimage import map_coordinates
    cy=(np.arange(96*n)+.5)/n; cx=(np.arange(128*n)+.5)/n
    CY,CX=np.meshgrid(cy,cx,indexing='ij')
    if kind=='leaf':
        src=rot_rgb; a=rot_a; Hs,Ws=a.shape
        X=(CX-38)*Ws/56.0; Y=(CY-21)*Hs/53.0
    else:
        src=big[...,:3]; a=big[...,3]/255; 
        X=(CX-6)*1.404+0.5; Y=(CY-1)*1.384+0.0
    P=s2l(src)*a[...,None]
    idx=[Y-.5,X-.5]
    Pc=np.stack([map_coordinates(P[...,k],idx,order=1,mode='constant') for k in range(3)],-1)
    Ac=map_coordinates(a,idx,order=1,mode='constant')
    Cn=np.stack([map_coordinates(src[...,k],idx,order=0,mode='constant') for k in range(3)],-1)
    An=map_coordinates(a,idx,order=0,mode='constant')
    return dict(P=Pc,A=Ac,Cn=Cn,An=An,n=n)
def pool(x,f):  # mean over fxf blocks of (h,w[,c])
    h,w=x.shape[:2]
    if x.ndim==2: return x.reshape(h//f,f,w//f,f).mean((1,3))
    return x.reshape(h//f,f,w//f,f,x.shape[2]).mean((1,3))
def shrink(S,f=None,sigma=.8,amt=.5):
    """area-average in linear light to canvas (f=8 -> 96x128) or 2x canvas (f=4); slight unsharp. returns A, Clin(unpremult), Csrgb"""
    f=f or S['n']
    A=pool(S['A'],f); P=pool(S['P'],f)
    if amt:
        Ab=ndi.gaussian_filter(A,sigma); A=np.clip(A+amt*(A-Ab),0,1)
        Pb=np.stack([ndi.gaussian_filter(P[...,k],sigma) for k in range(3)],-1)
        P=np.clip(P+amt*(P-Pb),0,None); P=np.minimum(P,A[...,None])
    C=np.clip(P/np.maximum(A,1e-4)[...,None],0,1)
    return A,C,l2s(C)
