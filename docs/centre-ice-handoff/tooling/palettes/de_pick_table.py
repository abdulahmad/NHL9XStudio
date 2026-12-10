"""aggregate de/*.pkl -> de_pick.csv ; pick rules in HANDOFF.md. python3 de_pick_table.py"""
import pickle,csv,os,sys
D='/workspace/tor-leaf/palettes/de/'; BUD=113; PEN=1.0; SEP=1.0    # option must beat the default by >=1.0 dE to count as separated
DEF_OPT=('d',45)
LOCKT=['bos','buf','fla','nyr','sj','van','vgk']; ELT=['ana','dal','det']
CUR={'bos':{'home':'rink','away':'rink','alt1':'rink'},'fla':'team','nyr':'team','sj':{'home':'team','away':'team','alt1':'rink','alt2':'team'},'van':'team','vgk':'team','buf':'team'}
NAME={'bos':'BOS','buf':'BUF','fla':'FLA','nyr':'NYR','sj':'SJS','van':'VAN','vgk':'VGK','ana':'ANA','dal':'DAL','det':'DET'}
rows=[]; picks={}
def cur(t,j):
    c=CUR[t]; return c.get(j) if isinstance(c,dict) else c
for t in LOCKT+ELT:
    p=D+t+'.pkl'
    if not os.path.exists(p): continue
    P=pickle.load(open(p,'rb')); R=P['res']; js=[]
    for k in R:
        if k[0] not in js: js.append(k[0])
    for j in js:
        if t in LOCKT:
            def get(lk,o): return R.get((j,lk,o[0],o[1]),{})
            vars_=['team','rink']; dopt=DEF_OPT; key=lambda v,o:(j,v,o[0],o[1]); curv=cur(t,j)
            opts=sorted({(k[2],k[3]) for k in R})
            lab={'team':'team-lock','rink':'rink-lock'}
            dE_t=R[key('team',dopt)].get('dE'); dE_r=R[key('rink',dopt)].get('dE'); ti_t=R[key('team',dopt)].get('tiles'); ti_r=R[key('rink',dopt)].get('tiles')
            cand=[(R[key(v,dopt)]['dE'],v) for v in vars_ if R[key(v,dopt)].get('tiles',999)<=BUD and R[key(v,dopt)].get('conf',0)==0]
            over=''
            if not cand: cand=[(R[key(v,dopt)]['dE'],v) for v in vars_]; over='BOTH OVER 113'
            pv=min(cand)[1]
        else:
            vars_=['auto_team','auto_rink','L=team,T=team','L=team,T=rink','L=rink,T=team','L=rink,T=rink']; opts=sorted({(k[2],k[3]) for k in R})
            dopt=('d',45) if t=='det' else ('d',0); key=lambda v,o:(j,v,o[0],o[1]); curv='auto_team'
            dE_t=R[key('L=team,T=team',dopt)].get('dE'); dE_r=R[key('auto_rink',dopt)].get('dE'); ti_t=R[key('L=team,T=team',dopt)].get('tiles'); ti_r=R[key('auto_rink',dopt)].get('tiles')
            cand=[(R[key(v,dopt)]['dE'],v) for v in vars_ if R[key(v,dopt)].get('tiles',999)<=BUD and R[key(v,dopt)].get('conf',0)==0]; over=''
            if not cand: cand=[(R[key(v,dopt)]['dE'],v) for v in vars_]; over='ALL OVER 113'
            pv=min(cand)[1]
        # conversion option for the picked variant
        ok=[(R[key(pv,o)]['dE'],o) for o in opts if R[key(pv,o)].get('tiles',999)<=BUD and 'dE' in R[key(pv,o)] and R[key(pv,o)].get('conf',0)==0]
        spread=max(x[0] for x in ok)-min(x[0] for x in ok) if ok else 0
        best=min(ok) if ok else (None,dopt); popt=dopt
        if ok and R[key(pv,dopt)]['dE']-best[0]>=SEP: popt=best[1]
        pr=R[key(pv,popt)]
        # second best variant margin
        others=sorted(c[0] for c in cand if c[1]!=pv); margin=(others[0]-min(cand)[0]) if others else 0
        ICE=pickle.load(open(D+'ice.pkl','rb')) if os.path.exists(D+'ice.pkl') else {}
        ie={}
        for st in ('cyan','white'):
            c=[(v['dE'],k[2]) for k,v in ICE.items() if k[0]==t and k[1]==j and k[3]==st and v['tiles']<=BUD and R[(j,k[2],'d',45 if t in LOCKT or t=='det' else 0)].get('conf',0)==0]
            if c:
                e,vv=min(c); gap=e-pr['dE']; ie[st]=(e,vv,ICE[(t,j,vv,st)]['tiles'],'WINS' if e+PEN<pr['dE'] else ('close' if gap<0.5 else 'no'))
        rows.append(dict(team=NAME[t],jersey=j,dE_rink=round(dE_r,2),tiles_rink=ti_r,dE_team=round(dE_t,2),tiles_team=ti_t,pick=pv,option=f'{popt[0]}'+(f'+hue{popt[1]}' if popt[1] else ''),
            dE_pick=round(pr['dE'],2),tiles_pick=pr['tiles'],margin_to_next=round(margin,2),option_spread=round(spread,2),current_default=curv,flip='YES' if curv and curv!=pv else '',note=over,**{f'ice_{st}_{k}':(round(ie[st][i],2) if k=='dE' else ie[st][i]) if st in ie else '' for st in ('cyan','white') for k,i in (('dE',0),('variant',1),('tiles',2),('verdict',3))}))
        picks[(t,j)]=dict(var=pv,opt=popt,img=pr['img'],dE=pr['dE'],tiles=pr['tiles'],row=rows[-1],ice={st:dict(img=ICE[(t,j,ie[st][1],st)]['img'],ndiff=ICE[(t,j,ie[st][1],st)]['ndiff'],dE=ie[st][0],variant=ie[st][1],tiles=ie[st][2],verdict=ie[st][3]) for st in ie})
w=csv.DictWriter(open('/workspace/tor-leaf/palettes/de_pick.csv','w',newline=''),fieldnames=list(rows[0])); w.writeheader(); w.writerows(rows)
pickle.dump(picks,open(D+'picks.pkl','wb'))
for r in rows: print(r)
