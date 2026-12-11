import numpy as np
from PIL import Image
REF='/workspace/tor-leaf/abdul-refs/tor-magenta-tiles-abdul.png'
OX,OY,ST=24,44,32
def detect():
    im=np.array(Image.open(REF).convert('RGB')).astype(int)
    mag=(im[...,0]>200)&(im[...,1]<60)&(im[...,2]>200)
    g=np.zeros((12,16),bool);frac=np.zeros((12,16))
    for ty in range(12):
        for tx in range(16):
            blk=mag[OY+ty*ST+2:OY+(ty+1)*ST-1,OX+tx*ST+2:OX+(tx+1)*ST-1]
            frac[ty,tx]=blk.mean();g[ty,tx]=blk.mean()>0.5
    return g,frac
def pixmask(g):
    m=np.zeros((96,128),bool)
    for ty in range(12):
        for tx in range(16):
            if g[ty,tx]: m[ty*8:ty*8+8,tx*8:tx*8+8]=True
    return m
if __name__=='__main__':
    g,frac=detect()
    print('ambiguous tiles (0.05<frac<0.95):',[(tx,ty,round(frac[ty,tx],2)) for ty in range(12) for tx in range(16) if .05<frac[ty,tx]<.95])
    for r in g:print(''.join('#' if v else '.' for v in r))
    print(int(g.sum()))
    print([(tx,ty) for ty in range(12) for tx in range(16) if g[ty,tx]])
