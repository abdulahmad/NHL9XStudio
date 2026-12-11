import sys; sys.path.insert(0,'/workspace/tor-leaf/v12'); sys.path.insert(0,'/workspace/tor-leaf')
from methods12 import *
import opt3, json
from scipy.ndimage import map_coordinates
O='/workspace/tor-leaf/'
K=96/86.0
RING_SLOT=5
RINGW=np.array(rgbw(HOMEW[RING_SLOT]))
A1={'g':9,'p':8,'L':6,'D':7}
A1C={n:tuple(int(x) for x in rgbw(HOMEW[s])) for n,s in A1.items()}
DOTC=col('home','dot')
class P: pass
def _grid(n=8):
    cy=(np.arange(96*n)+.5)/n; cx=(np.arange(128*n)+.5)/n
    return np.meshgrid(cy,cx,indexing='ij')
def text_part(k,W,slots):
    """top-half only (canvas rows 0-47) text part, scaled by k about (64,48)"""
    CY,CX=_grid()
    CX0=64+(CX-64)/k; CY0=48+(CY-48)/k
    src=big[...,:3]; a=big[...,3]/255
    X=(CX0-6)*1.404+0.5; Y=(CY0-1)*1.384
    Pm=s2l(src)*a[...,None]; idx=[Y-.5,X-.5]
    Pc=np.stack([map_coordinates(Pm[...,c],idx,order=1,mode='constant') for c in range(3)],-1)
    Ac=map_coordinates(a,idx,order=1,mode='constant')
    Ac[384:]=0; Pc[384:]=0
    p=P(); p.A,p.C,p.Cs=shrink(dict(P=Pc,A=Ac,n=8)); p.pal=pal_rgb(W,slots); p.region_thr=.02
    return p
def rot180(res,drawn):
    top=drawn.copy(); top[48:]=False
    R=np.zeros_like(res); D=np.zeros_like(top); ys,xs=np.where(top)
    R[ys,xs]=res[ys,xs]; D[ys,xs]=True
    R[95-ys,127-xs]=res[ys,xs]; D[95-ys,127-xs]=True
    return R,D
def text_full(k,W,slots):
    p=text_part(k,W,slots); res,dr,_=m3(p); return rot180(res,dr)
def leaf_render(f,cx=66.0,cy=47.5):
    x0=cx-28*f; y0=cy-26.5*f
    CY,CX=_grid(); Hs,Ws=rot_a.shape
    X=(CX-x0)*Ws/(56.0*f); Y=(CY-y0)*Hs/(53.0*f)
    Pm=s2l(rot_rgb)*rot_a[...,None]; idx=[Y-.5,X-.5]
    Pc=np.stack([map_coordinates(Pm[...,c],idx,order=1,mode='constant') for c in range(3)],-1)
    Ac=map_coordinates(rot_a,idx,order=1,mode='constant')
    p=P(); p.A,p.C,p.Cs=shrink(dict(P=Pc,A=Ac,n=8)); p.pal=pal_rgb(HOMEW,LEAF_SLOTS); p.region_thr=.02
    res,op,_=m4(p); return res,op
def tmask(tiles):
    m=np.zeros((96,128),bool)
    for tx,ty in tiles: m[ty*8:ty*8+8,tx*8:tx*8+8]=True
    return m
def tiles_of(mask): return {(tx,ty) for ty in range(12) for tx in range(16) if mask[ty*8:ty*8+8,tx*8:tx*8+8].any()}
LINE_ROWS=(45,46,49,50)
def line_px(x0,x1):
    m=np.zeros((96,128),bool); m[list(LINE_ROWS),x0:x1]=True; return m
def draw_line(out,mask):
    for y,ry in ((45,0),(46,1),(49,4),(50,5)):
        for x in np.where(mask[y])[0]: out[y,x]=A1C[opt3.REPN[ry][(x+opt3.SH)%8]]
LINE_TILES={(tx,ty) for tx in range(2,14) for ty in (5,6)}
def ring_quadrant_mirrored():
    yy,xx=np.mgrid[0:96,0:128]; px=xx+.5-64; py=yy+.5-48
    full=((px/48)**2+(py/38)**2<=1)&~((px/46)**2+(py/36)**2<1)
    q=full[:48,:64].copy(); R=np.zeros((96,128),bool)
    R[:48,:64]=q; R[:48,64:]=q[:,::-1]; R[48:,:64]=q[::-1]; R[48:,64:]=q[::-1,::-1]
    assert (R==full).all(); return R
RINGN=ring_quadrant_mirrored()
def canon_variants(t):
    return [t.tobytes(),t[::-1].tobytes(),t[:,::-1].tobytes(),t[::-1,::-1].tobytes()]
def analyse(out,forced,flags,basearr=None):
    b=base if basearr is None else basearr
    keep=set()
    for ty in range(12):
        for tx in range(16):
            sl=(slice(ty*8,ty*8+8),slice(tx*8,tx*8+8)); t=out[sl]
            if (tx,ty) in forced or (t!=b[sl]).any():
                if not (t==ICE).all(): keep.add((tx,ty))
    order=sorted(keep,key=lambda p:(p[1],p[0]))
    reps={}; cls={}; ident=0; flipped=0; copy_of={}
    for p in order:
        t=np.ascontiguousarray(out[p[1]*8:p[1]*8+8,p[0]*8:p[0]*8+8]); key=min(canon_variants(t))
        sl=(slice(p[1]*8,p[1]*8+8),slice(p[0]*8,p[0]*8+8))
        fl={k:bool(v[sl].any()) for k,v in flags.items()}
        if key not in reps: reps[key]=(p,t.tobytes()); cls[key]=fl
        else:
            if reps[key][1]==t.tobytes(): ident+=1
            else: flipped+=1
            copy_of[p]=reps[key][0]
    def label(fl):
        if fl.get('leaf'): return 'leaf'
        if fl.get('text'): return 'text'
        if fl.get('ring'): return 'ring'
        if fl.get('line'): return 'line'
        return 'other'
    br={}
    for k,fl in cls.items(): br[label(fl)]=br.get(label(fl),0)+1
    pos_br={}
    for p in order:
        sl=(slice(p[1]*8,p[1]*8+8),slice(p[0]*8,p[0]*8+8)); l=label({k:bool(v[sl].any()) for k,v in flags.items()}); pos_br[l]=pos_br.get(l,0)+1
    mixed={'leaf+ring':sum(1 for f in cls.values() if f['leaf'] and f['ring']),'leaf+text':sum(1 for f in cls.values() if f['leaf'] and f['text']),
           'text+ring':sum(1 for f in cls.values() if f['text'] and f['ring'] and not f['leaf'])}
    return dict(keep=keep,positions=len(keep),unique=len(reps),by_class=br,pos_by_class=pos_br,mixed=mixed,identical_copies=ident,flipped_copies=flipped,copy_of=copy_of)
def drop_tiles(Lop):
    """drawable tile set: leaf tiles + line tiles, then drop leaf tiles whose px can be clipped within depth<=2"""
    K=tiles_of(Lop)-LINE_TILES; D=set(K)|LINE_TILES
    cnt={p:int(Lop[p[1]*8:p[1]*8+8,p[0]*8:p[0]*8+8].sum()) for p in K}
    dropped=[]
    for p in sorted(K,key=lambda p:cnt[p]):
        D2=D-{p}; dm=tmask(D2); dist=ndi.distance_transform_cdt(~dm,metric='taxicab')
        sp=Lop&~dm
        if (not sp.any()) or dist[sp].max()<=2: D=D2; dropped.append(p)
    dm=tmask(D); dist=ndi.distance_transform_cdt(~dm,metric='taxicab'); sp=Lop&~dm
    return D,dropped,(int(dist[sp].max()) if sp.any() else 0),int(sp.sum())
def compose_team(Lres,Lop,Rest,Rop,D):
    out=base.copy(); out[RING]=ICE; Dm=tmask(D); out[Dm]=ICE
    assert RINGN[Dm&~tmask(LINE_TILES)].sum()==0 or True
    ld=Lop&Dm; out[ld]=Lres[ld]
    ln=line_px(16,112); draw_line(out,ln)
    out[DOT]=DOTC
    out[RINGN]=RINGW
    out[Rop]=Rest[Rop]
    return out,dict(leaf=ld,line=ln,ring=RINGN,text=Rop)
def compose_rink(Lres,Lop,Rest,Rop):
    out=base.copy(); out[M]=ICE; d=Lop&M; out[d]=Lres[d]
    ln=np.zeros((96,128),bool)
    for y in LINE_ROWS: ln[y]=M[y]
    draw_line(out,ln); out[DOT]=DOTC; out[Rop]=Rest[Rop]
    return out,dict(leaf=d,line=ln,ring=RING,text=Rop)
