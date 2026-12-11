import json,sys
from v2lib import *
S=0.162;OX=32;OY=47.5
LINEPAL={'L':(255,144,144),'D':(206,87,116),'p':(206,172,172),'g':(206,206,206)}
def pal_for(veined):
    P={0:(144,255,255),1:(255,255,255),2:(0,52,116),7:RINGC[0],8:RINGC[1],9:RINGC[2],
       10:(255,144,144),11:(206,87,116),12:(206,172,172),13:(206,206,206)}
    if veined: P.update({3:(0,0,52),5:(0,52,87),6:(0,0,87)})
    else: P.update({3:(0,0,87)})
    return P
def make_cls(veined):
    if not veined: return classes(S,thr=.30)
    nw,nh=int(round(W*S)),int(round(H*S))
    ds=lambda x:np.array(Image.fromarray(x.astype(np.float32),'F').resize((nw,nh),Image.BOX))
    A=ds(a);Wc=ds(wh0.astype(float));Dk=ds(dark0.astype(float))
    cov=A>.5;cls=np.zeros((nh,nw),np.uint8);cls[cov]=2
    r=Dk/np.maximum(A,1e-3);cls[cov&(r>.40)]=5;cls[cov&(r>.60)]=6
    wm=cov&(Wc/np.maximum(A,1e-3)>.30)
    hl=ndi.binary_dilation(wm,structure=ndi.generate_binary_structure(2,1))&cov&~wm
    cls[hl]=3;cls[wm]=1;return cls
def leaf_idx(veined):
    f=place(make_cls(veined),S,OX,OY)
    assert not (f[~MASK]==1).any()
    clipped=int(((f>0)&~MASK).sum());f=f.copy();f[~MASK]=0
    ring_hit=int(((f>0)&RING).sum())   # leaf px that would sit on ring px: ring wins
    f[RING&MASK]=0
    # ring px (in mask) keep their base colour
    for k,c in zip((7,8,9),RINGC):
        f[MASK&(base==c).all(-1)]=k
    return f,clipped,ring_hit
REP=np.array(Image.open('/workspace/tor-leaf/abdul-refs/red-line-repeat.png').convert('RGB')).astype(int)
lvl={146:144,182:172,219:206,73:87,109:116,255:255}
REP=np.vectorize(lambda v:lvl[v])(REP)
colidx={(206,206,206):13,(206,172,172):12,(255,144,144):10,(206,87,116):11,(144,255,255):0}
REPI=np.array([[colidx[tuple(p)] for p in row] for row in REP.tolist()])
SHIFT=3
def add_line(f):
    f=f.copy();xs=np.where(MASK[45])[0];covered=0
    for y,ry in ((45,0),(46,1),(49,4),(50,5)):
        for x in xs:
            if f[y,x] not in (0,): covered+=1
            f[y,x]=REPI[ry,(x+SHIFT)%8]
    return f,covered,xs
def compose(f,P):
    out=base.copy()
    out[MASK]=idx_to_rgb(f,P)[MASK]
    return out
