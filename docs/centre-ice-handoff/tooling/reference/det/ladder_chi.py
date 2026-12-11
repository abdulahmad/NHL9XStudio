import sys; sys.path.insert(0,'/workspace/tor-leaf/chi'); sys.path.insert(0,'/workspace/tor-leaf/aa'); sys.path.insert(0,'/workspace/tor-leaf/text'); sys.path.insert(0,'/workspace/tor-leaf/det')
import text_opts as T, aa_chi as A, perm, numpy as np, json, time, itertools, pickle
import chi_lib as CL, yremap as YR
from snap import *
b=A.b; BUDGET=113
def logo_B2(dx,dy,s):
    W=b.CHI_HOME; slots=b.LOGO_SLOTS
    sx,sy=perm.sx,perm.sy; X0,Y0=CL.SCX,CL.SCY; XR0=YR.SCX
    try:
        CL.SCX=X0-dx/(sx*s); CL.SCY=Y0-dy/(sy*s); YR.SCX=XR0-dx/YR.SX_T
        Lres0,Lop0=b.render_logo(sx,sy,s)
        p=b.sample_ref(True); p.pal=b.pal_rgb(W,slots); Sres,Sop=b.m4(p)[:2]
    finally: CL.SCX,CL.SCY,YR.SCX=X0,Y0,XR0
    Lres=Lres0.copy(); Lop=Lop0.copy(); gap=np.zeros((96,128),bool); gap[47:49]=True
    use=gap&Sop&b.INNER; Lres[use]=Sres[use]; Lop=Lop|use; Lop[gap&~use]=False
    return Lres,Lop
_cov={}
def text_cov(opt):
    if opt not in _cov:
        _cov[opt]=T.cov16(T.sx,T.sy) if opt=='d' else T.get_p(T.CFG['team']).A
    return _cov[opt]
def build(opt,dx=0,dy=0,s=1.0,elem=False,tile=False):
    c=T.CFG['team']; Lres,Lop=logo_B2(dx,dy,s)
    D,dropped,depth,spx=b.drop_tiles(Lop); old=perm.D; perm.D=D
    try:
        cov=text_cov(opt)
        if elem: cov,_=symmetrise_cov(cov,ops=('LR',),theta=0.85,sigma=3.0)
        r,d=T.quant_cov(cov,c); R,Dd=b.rot180(r,d)
        out,fl,tpal,subs=A.compose(Lres,Lop,R,Dd,'team','team',aa=True)
        a=A.count(out,fl); n=a['unique']; snaps=[]
        if tile:
            keep=a['keep']; roles=tile_roles_from_flags(fl,keep); out,snaps,_=snap_tiles(out,tpal,keep,roles,tau=3); n=A.count(out,fl)['unique']
        cf=A.conflicts(out,tpal)
    finally: perm.D=old
    return dict(n=n,out=out,snaps=len(snaps),conf=len(cf),depth=depth,spill=spx,logo_tiles=len(D-b.LINE_TILES))
def ladder(opt):
    log=[]; t0=time.time()
    r0=build(opt); log.append(dict(step='0 baseline',n=r0['n'],note=f'depth {r0["depth"]} spill {r0["spill"]}'))
    if r0['n']<=BUDGET: return log,r0
    ra=build(opt,elem=True); rb=build(opt,elem=True,tile=True)
    log.append(dict(step='1a element force-mirror (LR, theta .85)',n=ra['n'],saved=r0['n']-ra['n']))
    log.append(dict(step='1b + tile near-duplicate snap (tau 3 px)',n=rb['n'],saved=ra['n']-rb['n'],snaps=rb['snaps']))
    cur=ra if ra['n']<=BUDGET else rb
    if min(ra['n'],rb['n'])<=BUDGET:
        return log,(ra if ra['n']<=BUDGET else rb)
    # step 2 nudge
    cands=sorted([(abs(dx)+abs(dy),dx,dy) for dx in (-2,-1,0,1,2) for dy in (-1,0,1) if (dx,dy)!=(0,0)])
    best=None
    for _,dx,dy in cands:
        r=build(opt,dx,dy,1.0,True,True)
        if best is None or r['n']<best[0]['n']: best=(r,dx,dy)
        if r['n']<=BUDGET: break
    log.append(dict(step='2 nudge',n=best[0]['n'],dx=best[1],dy=best[2],saved=rb['n']-best[0]['n']))
    if best[0]['n']<=BUDGET: return log,best[0]
    bn=(best[1],best[2])
    for s in (0.99,0.98,0.97,0.96,0.95,0.94,0.93,0.92):
        r=build(opt,bn[0],bn[1],s,True,True)
        if r['n']<=BUDGET or s==0.92:
            log.append(dict(step='3 scale',n=r['n'],s=s,nudge=bn,saved=best[0]['n']-r['n'])); return log,r
if __name__=='__main__':
    res={}
    for opt in ('d','b'):
        t=time.time(); log,r=ladder(opt); res[opt]=log; print('opt',opt,json.dumps(log,default=int),'time',round(time.time()-t)); np.save(f'/workspace/tor-leaf/det/chi_perm1_{opt}_ladder.npy',r['out'])
    json.dump(res,open('/workspace/tor-leaf/det/ladder_chi.json','w'),default=int,indent=1)
