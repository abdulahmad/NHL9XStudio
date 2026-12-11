import sys; sys.path.insert(0,'/workspace/tor-leaf/det')
import det_build as B, numpy as np, pickle, json
from snap import *
R={}
def budget_text(fn):
    """prefer (d), else (b), else (e): first that fits 113"""
    tried=[]
    for m in 'dbe':
        r=fn(m); tried.append((m,r['a']['unique']))
        if r['a']['unique']<=113: r['tried']=tried; return r
    r['tried']=tried; return r
for j in B.JER:
    dec=B.decide('team',B.JER[j])
    def mk(m,dec=dec,j=j):
        r=B.build_team(j,dec,m); tot=44
        if dec['ring'][0]=='rink' and len(r['subs'])/tot>0.25:        # divide check: ring would be two-tone
            d2=dict(dec); d2['ring']=('team',1,'step 2 (rink $0C86) rejected by the tile divide: %d/%d ring tiles share a tile with team-palette art; kept team slot 15'%(len(r['subs']),tot))
            r=B.build_team(j,d2,m); r['dec']=d2
        return r
    r=budget_text(mk); R['team_'+j]=r
    a=r['a']; keep=a['keep']; fl=None
    print(j,'text',r['text_mode'],r['tried'],'unique',a['unique'],a['by_class'],'conf',len(r['conf']),'subs',len(r['subs']),'logo slots',r['logo_slots'],'A1',r['A1c'],'dot',r['dotc'],r['clip'])
dec=B.decide('rink',B.JER['home']); r=budget_text(lambda m:B.build_rink(dec,m)); R['rink']=r
print('rink text',r['text_mode'],r['tried'],'unique',r['a']['unique'],r['a']['by_class'],'conf',len(r['conf']),'logo slots',r['logo_slots'],'A1',r['A1c'],r['clip'])
pickle.dump(R,open('det_results.pkl','wb'))
for k,r in R.items(): np.save(f'det_{k}.npy',r['out'])
