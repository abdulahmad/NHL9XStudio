"""Recover the logo slivers hidden by the source's cut-out hollow-line gap from the thefaceoff.net centre-ice photo (unrotated, line vertical).
recover(S, photo, kind) -> (lrgb, la, info): S.lrgb/S.la with rows GA..GB (inside the outer ellipse) replaced by the photo, colour-corrected, dot inpainted."""
import numpy as np, cv2
from PIL import Image
GA,GB=60,69          # source rows replaced (gap 60.7..69.2 incl. the partial AA rows 60 and 69)
def ring_mask(rgb,a,kind):
    r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    if kind=='gold': return (a>0.5)&(r>200)&(g>140)&(b<120)
    if kind=='gold2': return (a>0.5)&(r>150)&(r>g)&(g>110)&(g>b+30)&(r-b>60)
    if kind=='teal': return (a>0.5)&(r<150)&(g>r+35)&(b>r+30)
    if kind=='blue': return (a>0.5)&(r<150)&(b>r+45)&(b>=g+15)
    if kind=='navy': return (a>0.5)&(r<125)&(g<130)&(b<160)&(b>r+10)&(r>=30)
    v=(r+g+b)/3; sp=np.max(rgb,-1)-np.min(rgb,-1); return (a>0.5)&(v>55)&(v<115)&(sp<18)
def bbox(m,minc):
    cx=np.where(m.sum(0)>=minc)[0]; cy=np.where(m.sum(1)>=minc)[0]; return cx.min(),cx.max()+1,cy.min(),cy.max()+1
def recover(S,photo,kind,crop=1000,drop_spanning_first=False):
    P=np.array(Image.open(photo).convert('RGB').rotate(90,expand=True)).astype(float); H,W=P.shape[:2]   # rink is drawn vertical in-game: rotate the photo CCW so the line is horizontal like the source
    crop=min(crop,W//2,H//2); P=P[H//2-crop:H//2+crop,W//2-crop:W//2+crop]
    m=ring_mask(P,np.ones(P.shape[:2]),kind)
    from scipy import ndimage as ndi
    if drop_spanning_first:   # local option (ANA/DET): drop the rink blue lines (components spanning the crop) BEFORE the size filter, then a lower threshold
        lab0,n0=ndi.label(m)
        for k,sl in enumerate(ndi.find_objects(lab0)):
            if sl[1].stop-sl[1].start>1500: m[lab0==k+1]=False
    lab,n=ndi.label(m); sz=ndi.sum(m,lab,range(1,n+1)); thr=(0.25*sz.max() if kind=='gold2' else max(8000,0.25*sz.max())) if kind in ('navy','blue','teal','gold2') else 8000
    if drop_spanning_first: thr=3000
    m=np.isin(lab,[i+1 for i,v in enumerate(sz) if v>thr])   # drop text outlines / small art; keep ring + big logo parts
    if kind in ('blue','teal','navy','gold2'):   # drop the rink blue lines (components spanning the crop)
        for k,sl in enumerate(ndi.find_objects(lab)):
            if sl[1].stop-sl[1].start>1500: m[lab==k+1]=False
    if drop_spanning_first:   # ring only: drop components not touching the centre band (e.g. ANA sponsor text on the left)
        lab,n=ndi.label(m)
        for k,sl in enumerate(ndi.find_objects(lab)):
            if sl[1].stop<m.shape[1]*0.35 or sl[1].start>m.shape[1]*0.65: m[lab==k+1]=False
    px0,px1,py0,py1=bbox(m,25)
    # photo rails: the real line's two thin red rails (and their pale halos) hide the logo; replace those rows inside the ring from the nearest clean row
    cxp=(px0+px1)//2; cs=slice(px0+90,px1-90); seg=P[:,cs]
    redm=(seg[...,0]>150)&(seg[...,0]-seg[...,1]>60)&(abs(seg[...,1]-seg[...,2])<28)       # red rails (gold/orange art has g-b large and is excluded)
    cnt=redm.mean(1); cyp=(py0+py1)//2; rr=np.where((cnt>0.30)&(abs(np.arange(len(cnt))-cyp)<0.10*(py1-py0)))[0]   # only rails near the centre line (not the red key icons)
    runs=[]
    for y in rr:
        if runs and y-runs[-1][1]<=2: runs[-1][1]=y
        else: runs.append([y,y])
    HALO=9    # photo px of pale halo each side of a rail (about 0.5 source px)
    P=P.copy()
    if len(runs)>=2:   # two rails: replace each rail + its white/red halo (outer side 9 px, inner side 3 px); the hollow interior between them is real logo and is kept
        (a1,b1),(a2,b2)=runs[0],runs[-1]
        for lo,hi in ((a1-9,b1+3),(a2-3,b2+9)):
            mid=(lo+hi)//2
            P[lo:mid+1,px0:px1]=P[lo-1,px0:px1][None]; P[mid+1:hi+1,px0:px1]=P[hi+1,px0:px1][None]
    rails=runs
    cxp=(px0+px1)//2; cyp=(py0+py1)//2; pt=P[cyp-60:cyp+60,cxp-60:cxp+60].astype(np.uint8)       # centre dot (blue): inpainted at photo resolution; the pipeline draws its own stock dot
    dm=((pt[...,2]>180)&(pt[...,2].astype(int)-pt[...,0]>90)&(pt[...,2].astype(int)-pt[...,1]>60)).astype(np.uint8)
    dm=cv2.dilate(dm,np.ones((9,9),np.uint8)); dotpx_photo=int(dm.sum())
    P[cyp-60:cyp+60,cxp-60:cxp+60]=cv2.inpaint(pt,dm,9,cv2.INPAINT_TELEA)
    sm=ring_mask(S.lrgb,S.la,kind); sx0,sx1,sy0,sy1=bbox(sm,4)
    fx=(sx1-sx0)/(px1-px0); fy=(sy1-sy0)/(py1-py0)
    # photo -> source pixel coords: xs=sx0+(xp-px0)*fx ; resample onto the source grid with area averaging
    Ps=cv2.resize(P,None,fx=fx,fy=fy,interpolation=cv2.INTER_AREA)      # scaled photo, origin = photo (0,0)
    M=np.float64([[1,0,sx0-px0*fx],[0,1,sy0-py0*fy]])
    R=cv2.warpAffine(Ps,M,(S.lrgb.shape[1],S.lrgb.shape[0]),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    # colour-correct photo->source with a 3x3 affine fitted on opaque logo px near (not in) the gap
    yy,xx=np.mgrid[0:130,0:164]; eo=((xx+.5-82.05)/56.0)**2+((yy+.5-64.93)/44.8)**2
    fit=(S.la>0.99)&(eo<1)&(((yy>=GA-14)&(yy<GA))|((yy>GB)&(yy<=GB+14)))
    A=np.c_[R[fit],np.ones(fit.sum())]; T=S.lrgb[fit]
    X,*_=np.linalg.lstsq(A,T,rcond=None)
    Rc=np.clip(np.c_[R.reshape(-1,3),np.ones(R.shape[0]*R.shape[1])]@X,0,255).reshape(R.shape)
    err=np.abs(Rc[fit]-T).mean()
    lrgb=S.lrgb.copy(); la=S.la.copy()
    rows=(yy>=GA)&(yy<=GB)&(eo<1.0)
    # dot (centre blue) inpainted: its colour is far bluer than any logo colour
    dot=rows&(Rc[...,2]>170)&(Rc[...,2]>Rc[...,0]+90)&(abs(xx+.5-82.05)<7)&(abs(yy+.5-64.93)<7)
    dot=cv2.dilate(dot.astype(np.uint8),np.ones((3,3),np.uint8))>0
    Rr=Rc.copy().astype(np.uint8); Rr=cv2.inpaint(Rr,dot.astype(np.uint8)*255,3,cv2.INPAINT_TELEA).astype(float)
    lrgb[rows]=Rr[rows]; la[rows]=1.0
    return lrgb,la,dict(rails=rails,halo=HALO,scale=(fx,fy),photo_bbox=(px0,px1,py0,py1),src_bbox=(sx0,sx1,sy0,sy1),fit_err=float(err),n_fit=int(fit.sum()),rows=int(rows.sum()),dot_px=dotpx_photo),Rc

def native_big(S,Rc,orig_rgb,orig_a):
    """native 164x130 big logo layer with the line gap rebuilt from the photo (rows GA..GB inside the OUTER ellipse, ring included), original centre dot kept"""
    from scipy.ndimage import map_coordinates
    yy,xx=np.mgrid[0:130,0:164]; cx,cy=82.05,64.93
    r=np.sqrt(((xx+.5-cx)/59.07)**2+((yy+.5-cy)/47.22)**2)          # 1.0 = outer edge of the ring
    rows=(yy>=GA)&(yy<=GB)&(r<=1.06)
    # colour: photo, but near the outer edge take the colour from 3 px further inside (avoids white-background mixing)
    k=np.where(r>0.945,0.945/np.maximum(r,1e-6),1.0)
    X=cx+(xx+.5-cx)*k-.5; Y=cy+(yy+.5-cy)*k-.5
    col=np.stack([map_coordinates(Rc[...,c],[Y,X],order=1,mode='nearest') for c in range(3)],-1)
    a=np.clip((1-r)*50+0.5,0,1)
    rgb=orig_rgb.copy(); al=orig_a.copy()
    rgb[rows]=col[rows]; al[rows]=a[rows]
    # ring band (outer part): the photo mixes the red rails/solid band into it, so take the ring colour from the nearest intact source row above/below the gap at the same column
    for y,x in zip(*np.where(rows&(r>0.925))):
        yr=GA-1 if y<=64 else GB+1
        if orig_a[yr,x]<0.9: al[y,x]=orig_a[yr,x]; rgb[y,x]=orig_rgb[yr,x]; continue     # soft/transparent source pixel in the ring band (SJ: gap between outline and fill): continue it through the line gap
        cand=[xx_ for xx_ in sorted(range(max(0,x-3),x+4),key=lambda q:abs(q-x)) if orig_a[yr,xx_]>0.9]
        if cand: rgb[y,x]=orig_rgb[yr,cand[0]]
    # centre dot from the original art
    dm=(np.abs(xx+.5-cx)<6)&(np.abs(yy+.5-cy)<6)&(orig_a>0.5)&(orig_rgb[...,2]>170)&(orig_rgb[...,2]-orig_rgb[...,0]>100)
    rgb[dm]=orig_rgb[dm]; al[dm]=1.0
    return rgb,al
