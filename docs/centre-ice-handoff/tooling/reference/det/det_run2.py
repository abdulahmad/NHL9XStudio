import sys; sys.path.insert(0,'/workspace/tor-leaf/det')
import det_build as B, numpy as np, pickle
import det_text as AT
from snap import *
import line_over as LO, opt3, pattern_line as PL
RINK_COV=None
def rink_cov():
    global RINK_COV
    if RINK_COV is None: RINK_COV=B.ring_cov(outer=(43.5,34),inner=(41,31.5))
    return RINK_COV
def aa_rink_ring(r,jersey):
    """rink mode: replace the base (aliased, blue) ring with the AA grey ring from the source"""
    out=r['out'].copy(); cov=rink_cov(); tp=r['tp']
    pal=B.cols(B.RINKW)
    blue=[(144,206,255),(144,172,255),(116,144,206)]
    bm=np.zeros((96,128),bool)
    for c in blue: bm|=(out==np.array(c)).all(-1)
    out[bm]=B.ICE
    ringc=tuple(int(v) for v in B.nearest_slot(B.RINKW,B.KEY['ring'])[2])
    gaprows=B.GF[:,0]
    for y,x in zip(*np.where(cov>0.03)):
        c=cov[y,x]*gaprows[y]
        if c<=0.03: continue
        if r['Top'][y,x] or r['Lop'][y,x]: continue
        t=(x//8,y//8)
        if tp.get(t)=='team':     # a tile that already holds team-palette text: its ring pixels must come from the team palette
            tpal=B.cols(B.JER[jersey]); tc=B.nearest_slot(B.JER[jersey],B.KEY['ring'])[2]
            out[y,x]=B.aa_pixel(out[y,x],np.array(tc,np.uint8),tpal,c)
        else: out[y,x]=B.aa_pixel(out[y,x],np.array(ringc,np.uint8),pal,c)
    return out,ringc

LINE_OVER=True
# Abdul: tile-saving tricks only when over the 113 budget. Ladder step 1 = element force-mirror (text rot180).
SYM_BY={'home':False,'away':False,'alt1':False,'alt2':False,'rink':False}
KEEP=dict(mode='keep',k=1,shift=0,gap=2)
def stats(r,PLd):
    return r['a']['unique'],len(r['conf'])
DITHER={}
def retile_ring(r,jersey):
    """per-tile palette arrangement: a team-palette tile whose non-ring art only uses colours the rink palette also has is moved to the
    rink palette, so the ring there can use the lighter rink grey (+ rink AA shades) instead of a dark team neutral"""
    if r['dec']['ring'][0]!='rink': r['ring_tiles']=None; return
    out=r['out'].copy(); tp=dict(r['tp']); cov=B.COV*B.GF
    rp=(cov>0.03)&~r['Top']&~r['Lop']&~B.DOT; rp[45:51]=False
    rpal=[tuple(int(v) for v in c) for c in B.cols(B.RINKW)]; rset=set(rpal)
    ringc=np.array(B.nearest_slot(B.RINKW,B.KEY['ring'])[2],np.uint8); moved=[]; stay=[]; keep_rink=0
    for ty in range(12):
        for tx in range(16):
            sl=(slice(ty*8,ty*8+8),slice(tx*8,tx*8+8))
            if not rp[sl].any(): continue
            if tp.get((tx,ty))=='rink': keep_rink+=1; continue
            art={tuple(int(v) for v in c) for c in out[sl][~rp[sl]]}
            if art<=rset:
                for y,x in zip(*np.where(rp[sl])):
                    Y,X=ty*8+y,tx*8+x
                    out[Y,X]=B.aa_pixel(B.ICE,ringc,rpal,cov[Y,X])
                tp[(tx,ty)]='rink'; moved.append((tx,ty))
            else: stay.append((tx,ty))
    # home only: remaining team-palette ring tiles have no mid grey (only 52 / 206): checkerboard 52/206 averages ~129, close to the source ~122
    if DITHER.get(jersey):
        for (tx,ty) in stay:
            for y,x in zip(*np.where(rp[ty*8:ty*8+8,tx*8:tx*8+8])):
                Y,X=ty*8+y,tx*8+x
                if cov[Y,X]>=0.5: out[Y,X]=(52,52,52) if (X+Y)%2==0 else (206,206,206)
    r['out']=out; r['tp']=tp; r['ring_tiles']=dict(rink_from_start=keep_rink,moved=len(moved),team_left=len(stay),total=keep_rink+len(moved)+len(stay),team_tiles=stay)
    r['conf']=B.conflicts(out,tp,PLof(jersey)); r['a']=B.analyse(out,set(r['a']['keep']),r['fl'])

def PLof(j): return {'team':B.cols(B.JER[j]),'rink':B.cols(B.RINKW)}
def build(mode,jersey,tm,adj=KEEP):
    B.ADJ=adj
    AT.SYM=SYM_BY['rink' if mode=='rink' else jersey]
    if mode=='team':
        dec=B.decide('team',B.JER[jersey]); r=B.build_team(jersey,dec,tm)
        # divide check on the ring borrow (as DET)
        dec=r['dec']
    else:
        dec=B.decide('rink',B.JER[jersey]); r=B.build_rink(dec,tm,jersey)
    PLd=PLof(jersey)
    o2,fx=B.fix_text_aa(r['out'],r['tp'],PLd,r['Top'],r['Tg'],r['To'],dec['grey'][0],dec['orange'][0])
    # solid text colour borrowed from the other palette inside a tile owned by this palette (divide): use the tile palette's nearest neutral slot
    o2=o2.copy(); fx=list(fx)
    for (tx,ty),pn,bad in B.conflicts(o2,r['tp'],PLd):
        for y in range(ty*8,ty*8+8):
            for x in range(tx*8,tx*8+8):
                c=tuple(int(v) for v in o2[y,x])
                if c in bad and r['Top'][y,x]:
                    q=B.nearest_slot(B.JER[jersey] if pn=='team' else B.RINKW,c)[2]; o2[y,x]=q; fx.append(((tx,ty),c,tuple(int(v) for v in q)))
    r['out']=o2; r['fixed']=fx; r['conf']=B.conflicts(o2,r['tp'],PLd)
    r['a']=B.analyse(o2,set(r['a']['keep']),r['fl'])
    if mode=='rink':
        o3,ringc=aa_rink_ring(r,jersey); r['out']=o3
    pal_line=B.cols(B.JER[jersey]) if mode=='team' else B.cols(B.RINKW)
    patt=PL.continued(B.base,PL.palette_map(pal_line))
    out=r['out'].copy()
    for y in range(45,51):
        for x in range(128):
            if r['Lop'][y,x] or B.DOT[y,x]: continue
            c=tuple(int(v) for v in patt[y-45,x]); t=(x//8,y//8)
            tpn=r['tp'].get(t)
            if tpn is not None and c not in set(tuple(int(v) for v in q) for q in PLd[tpn]) and c!=tuple(int(v) for v in B.ICE):
                c=tuple(int(v) for v in B.nearest_slot(B.JER[jersey] if tpn=='team' else B.RINKW,c)[2])   # line pixel in a tile owned by the other palette: nearest slot of that palette
            out[y,x]=c
    r['out']=out; r['pattern']=patt
    if mode=='team': retile_ring(r,jersey)
    if LINE_OVER:
        cov=B.COV if mode=='team' else rink_cov()
        red=tuple(int(v) for v in r['A1c']['D']); o3=r['out'].copy(); n=0
        for y in range(45,51):
            for x in np.where(cov[y]>0.5)[0]:
                t=(int(x)//8,y//8); o3[y,x]=B.nearest_slot(B.JER[jersey],red)[2] if r['tp'].get(t)=='team' and mode=='rink' else red; n+=1
        r['out']=o3; r['line_over_px']=n
        r['a']=B.analyse(o3,set(r['a']['keep']),r['fl']); r['conf']=B.conflicts(o3,r['tp'],PLd)
    return r
def text_line_stats(r):
    Top=r['Top']; ln=B.line_px(16,112)
    linerows=np.zeros((96,128),bool); linerows[[45,46,49,50]]=True
    return dict(text_on_line=int((Top&ln).sum()),text_in_linerows_outside_line=int((Top&linerows&~ln).sum()))
if __name__=='__main__':
    R={}
    for j in B.JER:
        for tm in 'dbe':
            r=build('team',j,tm); print('team',j,tm,r['a']['unique'],r['a']['by_class'],'conf',len(r['conf']),'ring subs',len(r['subs']),text_line_stats(r),r['clip'])
        for tm in 'd':
            pass
    for tm in 'dbe':
        r=build('rink','home',tm); print('rink',tm,r['a']['unique'],r['a']['by_class'],'conf',len(r['conf']),text_line_stats(r),r['clip'])
