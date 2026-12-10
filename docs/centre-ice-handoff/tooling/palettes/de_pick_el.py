"""python3 de_pick_el.py <ana|dal|det> : dE auto-pick for the element-decision teams (decide() per element; logo+ring vs text may pick independently).
Variants per jersey: default team-start (auto borrow), default rink-start, and the four forced (logo+ring, text) in {team,rink}^2. Same dE as de_pick.py."""
import sys,os,pickle
T=sys.argv[1]; os.environ['JERSEY_CSV']='/workspace/tor-leaf/palettes/colours_pc_matched.csv'
sys.path.insert(0,'/workspace/tor-leaf/palettes'); sys.path.insert(0,'/workspace/tor-leaf/'+T); sys.path.insert(0,'/workspace/tor-leaf/shared')
import importlib,numpy as np
from de_pick_core import lab,dE
A=importlib.import_module(T+'_run2' if T!='dal' else 'dal_run'); B=importlib.import_module(T+'_build')
def source_view():
    _s=getattr(B,'SCALE',1.0); sx,sy=B.CL.axis_scales(96*_s,76*_s)
    p=(B.sample_B if hasattr(B,'sample_B') else B.CL.sample_src)(B.S.lrgb,B.S.la,sx,sy,1.0) if hasattr(B,'sample_B') else B.CL.sample_src(B.S.lrgb,B.S.la,sx,sy,1.0)
    pt=B.CL.sample_src(B.S.trgb,B.S.ta,sx,sy,1.0)
    ice=B.s2l(B.ICE)[None,None,:]; lin=p.A[...,None]*p.C+(1-p.A[...,None])*ice; lin=pt.A[...,None]*pt.C+(1-pt.A[...,None])*lin
    return np.round(B.l2s(lin)).astype(np.uint8),1-(1-p.A)*(1-pt.A)
OPTS=[('b',0),('d',0)]+([('d',45),('d',25)] if T=='det' else [])
JS=tuple(B.JER) if not os.environ.get('ONLY') else (os.environ['ONLY'],)
orig=B.decide; FORCE={}
def decide(start,Wj,*a,**k):
    d=dict(orig(start,Wj,*a,**k))
    for e,w in FORCE.items():
        if e in d and d[e][0]!=w: d[e]=(w,1,'forced '+w)
    return d
B.decide=decide
VAR={'auto_team':('team',{}),'auto_rink':('rink',{}),
 'L=team,T=team':('team',dict(logo='team',ring='team',grey='team',orange='team')),'L=team,T=rink':('team',dict(logo='team',ring='team',grey='rink',orange='rink')),
 'L=rink,T=team':('team',dict(logo='rink',ring='rink',grey='team',orange='team')),'L=rink,T=rink':('team',dict(logo='rink',ring='rink',grey='rink',orange='rink'))}
if __name__=='__main__':
    SRC,AL=source_view(); res={}
    for j in JS:
        for vn,(mode,fc) in VAR.items():
            for tm,h in OPTS:
                B.HUE_AA=h; FORCE.clear(); FORCE.update(fc)
                try:
                    r=A.build('rink' if vn=='auto_rink' else 'team',j,tm); lad=''
                    if r['a']['unique']>113 and hasattr(A,'SYM_BY'):     # ladder step 1: text force-mirror, only when over budget
                        old=dict(A.SYM_BY); A.SYM_BY[j]=True; A.SYM_BY['rink']=True; r=A.build('rink' if vn=='auto_rink' else 'team',j,tm); lad='ladder1 text force-mirror'; A.SYM_BY.update(old)
                    res[(j,vn,tm,h)]=dict(img=r['out'],tiles=r['a']['unique'],conf=len(r['conf']),dE=dE(r['out'],SRC,AL),dec={e:v[0] for e,v in r['dec'].items()},ladder=lad)
                except Exception as e: res[(j,vn,tm,h)]=dict(err=repr(e)[:150])
    if os.environ.get('ONLY'):
        old=pickle.load(open(f'/workspace/tor-leaf/palettes/de/{T}.pkl','rb')); old['res'].update(res); res=old['res']
    pickle.dump(dict(res=res,src=SRC,al=AL),open(f'/workspace/tor-leaf/palettes/de/{T}.pkl','wb'))
    for k,v in res.items(): print(k,v.get('tiles'),round(v.get('dE',-1),2),v.get('conf'),v.get('err',''))
