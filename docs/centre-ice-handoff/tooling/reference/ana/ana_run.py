import sys; sys.path.insert(0,'/workspace/tor-leaf/ana')
import ana_build as B, numpy as np, pickle
from snap import *
KEEP=dict(mode='keep',k=1,shift=0,gap=2)
def stats(r,PLd):
    return r['a']['unique'],len(r['conf'])
def PLof(j): return {'team':B.cols(B.JER[j]),'rink':B.cols(B.RINKW)}
def build(mode,jersey,tm,adj=KEEP):
    B.ADJ=adj
    if mode=='team':
        dec=B.decide('team',B.JER[jersey]); r=B.build_team(jersey,dec,tm)
        # divide check on the ring borrow (as DET)
        ringm=(B.COV*B.GF)>0.03; tot=len(B.tile_roles(dict(r=ringm)))
        if dec['ring'][0]=='rink' and len(r['subs'])/tot>0.25:
            d2=dict(dec); d2['ring']=('team',1,f"step 2 rejected by the divide ({len(r['subs'])}/{tot} ring tiles share a tile with team-palette art); kept team slot 15 teal")
            r=B.build_team(jersey,d2,tm); r['dec']=d2
        dec=r['dec']
    else:
        dec=B.decide('rink',B.JER[jersey]); r=B.build_rink(dec,tm,jersey)
    PLd=PLof(jersey)
    o2,fx=B.fix_text_aa(r['out'],r['tp'],PLd,r['Top'],r['Tg'],r['To'],dec['grey'][0],dec['orange'][0])
    r['out']=o2; r['fixed']=fx; r['conf']=B.conflicts(o2,r['tp'],PLd)
    r['a']=B.analyse(o2,set(r['a']['keep']),r['fl'])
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
