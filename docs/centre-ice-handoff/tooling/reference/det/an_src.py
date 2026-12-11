import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.ndimage import map_coordinates
SRC='/workspace/tor-leaf/native/studio-main/leagues/current/art/ice/'
def rd(p):
    c=np.array(Image.open(SRC+p).convert('RGBA')).astype(float); return c[...,3]/255,c[...,:3]
la,lrgb=rd('big/DET.png'); ta,trgb=rd('big/text/DET.png')
cx,cy=82.05,64.93
if __name__=='__main__':
    yy,xx=np.mgrid[0:130,0:164]
    eo=((xx+.5-cx)/59.07)**2+((yy+.5-cy)/47.22)**2; ei=((xx+.5-cx)/56.9)**2+((yy+.5-cy)/45.5)**2
    ring=(la>0.1)&(eo<=1.04)&(ei>=0.96)
    rc=lrgb[(la>.9)&(eo<=1.0)&(ei>=1.0)]
    print('ring px',ring.sum(),'median ring colour',np.median(lrgb[ring&(la>.9)],0))
    # ring alpha around: gap
    ang=np.degrees(np.arctan2(yy+.5-cy,xx+.5-cx))
    r=ring&(la>.2); print('ring present angles near horizontal: right side rows',[ (y,round(float(la[y,130:142].max()),2)) for y in range(56,75)])
    # logo components
    lg=(la>0.1)&~ndi.binary_dilation(ring,iterations=1)
    lab,n=ndi.label(lg); print('logo comps',n,[ (i,int((lab==i).sum())) for i in range(1,n+1) if (lab==i).sum()>5])
    ys,xs=np.where(lg); print('logo bbox',xs.min(),xs.max(),ys.min(),ys.max())
    cols=lrgb[lg&(la>.9)].astype(int); 
    from collections import Counter
    print('logo top colours',Counter(map(tuple,(cols//16*16))).most_common(8))
    # text comps
    m=ta>0.15; mm=ndi.binary_dilation(m,iterations=3); lab,n=ndi.label(mm); print('text comps',n)
    for i in range(1,n+1):
        c=(lab==i)&m; ys,xs=np.where(c)
        if c.sum()<5: continue
        col=np.median(trgb[c&(ta>.8)],0).astype(int) if (c&(ta>.8)).any() else None
        print(i,'area',int(c.sum()),'bbox x',xs.min(),xs.max(),'y',ys.min(),ys.max(),'col',col)
    # symmetry: mirror LR about cx for each comp, best shift
    for i in range(1,n+1):
        c=(lab==i)&m
        if c.sum()<20: continue
        best=None
        a=ta*c
        for dx in np.linspace(-2,2,17):
            X=2*cx-1-xx+dx
            r_=map_coordinates(ta,[yy,X],order=1,mode='constant')
            # compare with other comps only: IoU of a vs r_ restricted to overall text
            io=np.minimum(a,r_).sum()/np.maximum(a,r_).sum()
            if best is None or io>best[0]: best=(io,dx)
        print(i,'LR mirror IoU vs ALL text best',round(best[0],3),'dx',best[1])
