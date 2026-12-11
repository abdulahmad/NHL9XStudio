import numpy as np, os, shutil
from PIL import Image
from scipy.ndimage import map_coordinates, binary_fill_holes, binary_dilation
SRC='/workspace/tor-leaf/native/studio-main/leagues/current/art/ice'
OUT='/workspace/tor-leaf/native/natives_out'
SCX,SCY=82.05,64.93; SXR,OXR=0.1625,23.5; SYR,OYR=0.129,24.5
AX_O,AY_O=59.07,47.22; AX_I,AY_I=56.9,45.5
RING_CHI=np.array([199,107,119],float)
def s2l(c):
    c=np.asarray(c,float)/255.; return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def l2s(l):
    l=np.clip(l,0,1); return np.where(l<=.0031308,l*12.92,1.055*l**(1/2.4)-.055)*255
ref=np.array(Image.open('/workspace/tor-leaf/chi/abdul-refs/chi_full_logo_with_line.png').convert('RGB')).astype(float)
ccw=np.rot90(ref,1).copy()
mn=ccw.min(-1); sat=ccw.max(-1)-ccw.min(-1); fg=(mn<232)|(sat>12)
fg2=fg.copy(); fg2[301:333]=False; alpha=binary_fill_holes(fg2); alpha[301:333]=fg[301:333]
redline=np.zeros(alpha.shape,bool); redline[303:309]=True; redline[325:331]=True
alpha=alpha&~redline
# ref's own blue centre dot (the line layer supplies the game dot)
r,g,b=ccw[...,0],ccw[...,1],ccw[...,2]
dot=(b>r+30)&(b>g+10); dot[:300]=False; dot[340:]=False; dot[:,:200]=False; dot[:,520:]=False
dot=binary_dilation(dot,iterations=3); alpha=alpha&~dot
alpha=alpha.astype(float)
smooth=lambda t: t*t*(3-2*t)
def make_inv(c_y,k,Kc,UT=250.,UB=365.):
    creg=lambda u: c_y+k*(SYR*np.asarray(u,float)+OYR-SCY)
    KU=[303.,309.,325.,331.]
    def cmap(u):
        u=np.asarray(u,float); c=creg(u).copy()
        ins=(u>=KU[0])&(u<=KU[-1]); c[ins]=np.interp(u[ins],KU,Kc)
        t=(u>=UT)&(u<KU[0]); s=(u[t]-UT)/(KU[0]-UT); c[t]=creg(u[t])+(Kc[0]-creg(KU[0]))*smooth(s)
        bm=(u>KU[-1])&(u<=UB); s=(UB-u[bm])/(UB-KU[-1]); c[bm]=creg(u[bm])+(Kc[-1]-creg(KU[-1]))*smooth(s)
        return c
    uu=np.linspace(-50,800,850001); cc=cmap(uu); assert (np.diff(cc)>0).all()
    return lambda y: np.interp(y,cc,uu)
def ell_cov(W,H,c,ax,ay,n=8):
    ys=(np.arange(H*n)+.5)/n-c[1]; xs=(np.arange(W*n)+.5)/n-c[0]; X,Y=np.meshgrid(xs,ys)
    return ((X/ax)**2+(Y/ay)**2<=1).astype(float)
def render(W,H,k,c,Kc,n=8):
    inv=make_inv(c[1],k,Kc)
    ys=(np.arange(H*n)+.5)/n; xs=(np.arange(W*n)+.5)/n
    PY,PX=np.meshgrid(ys,xs,indexing='ij')
    X=(SCX+(PX-c[0])/k-OXR)/SXR; U=inv(PY)
    idx=[U-.5,X-.5]
    Pm=s2l(ccw)*alpha[...,None]
    Pc=np.stack([map_coordinates(Pm[...,i],idx,order=1,mode='constant') for i in range(3)],-1)
    Ac=map_coordinates(alpha,idx,order=1,mode='constant')
    inner=ell_cov(W,H,c,AX_I*k,AY_I*k,n); outer=ell_cov(W,H,c,AX_O*k,AY_O*k,n); ring=np.clip(outer-inner,0,1)
    Ac=Ac*inner; Pc=Pc*inner[...,None]               # logo trimmed to inside the ring
    # ring over logo
    rl=s2l(RING_CHI)
    Pc=Pc*(1-ring[...,None])+rl*ring[...,None]; Ac=Ac*(1-ring)+ring
    sh=lambda a: a.reshape(H,n,W,n,*a.shape[2:]).mean((1,3))
    P=sh(Pc); A=sh(Ac)
    from scipy.ndimage import gaussian_filter
    Pb=np.stack([gaussian_filter(P[...,i],0.8) for i in range(3)],-1)
    P=np.clip(P+0.5*(P-Pb),0,A[...,None])   # unsharp (same recipe as the Genesis shrink: sigma 0.8, amount 0.5)
    col=np.where(A[...,None]>1e-6,P/np.maximum(A[...,None],1e-6),0)
    out=np.zeros((H,W,4),np.uint8); out[...,:3]=np.round(l2s(col)).astype(np.uint8); out[...,3]=np.round(np.clip(A,0,1)*255).astype(np.uint8)
    out[out[...,3]==0,:3]=0
    return out
if __name__=='__main__':
    K=0.7230
    rg=render(116,94,K,(58.0,46.95),[45.,46.,48.,49.])
    big=render(164,130,1.0,(82.05,64.93),[63.,64.,66.,67.])
    for d in ('rgba','text','line','big','big/text'):
        os.makedirs(f'{OUT}/{d}',exist_ok=True)
    Image.fromarray(rg,'RGBA').save(f'{OUT}/rgba/CHI.png'); Image.fromarray(big,'RGBA').save(f'{OUT}/big/CHI.png')
    for d in ('text','line','big/text'): shutil.copy(f'{SRC}/{d}/CHI.png',f'{OUT}/{d}/CHI.png')
    for d in ('rgba','text','line','big','big/text'): shutil.copy(f'{SRC}/{d}/TOR.png',f'{OUT}/{d}/TOR.png')
    print('done')
