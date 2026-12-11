import sys; sys.path.insert(0,'/workspace/tor-leaf/ana')
import ana_run as A, numpy as np, pickle
OPTS=[('keep','A. Source placement (keep)',dict(mode='keep',k=1,shift=0,gap=2)),
      ('shift1','B. Nudge text away from line, 1 px',dict(mode='shift',k=1,shift=1.0,gap=2)),
      ('shift2','C. Nudge text away from line, 2 px',dict(mode='shift',k=1,shift=2.0,gap=2)),
      ('sq90','D. Per-axis text squeeze 0.90',dict(mode='squeeze',k=0.90,shift=0,gap=3)),
      ('sq80','E. Per-axis text squeeze 0.80',dict(mode='squeeze',k=0.80,shift=0,gap=3))]
def linemask(mode):
    ln=np.zeros((96,128),bool)
    if mode=='team': ln=A.B.line_px(16,112)
    else:
        for y in A.B.LINE_ROWS: ln[y]=A.B.M[y]
    return ln
if __name__=='__main__':
    res={}
    for mode in ('team','rink'):
        for key,lab,adj in OPTS:
            r=A.build(mode,'home','d',adj); ln=linemask(mode); Top=r['Top']
            linerows=np.zeros((96,128),bool); linerows[[45,46,49,50]]=True
            lt={(x//8,y//8) for y,x in zip(*np.where(ln))}; tt={(x//8,y//8) for y,x in zip(*np.where(Top))}
            # gap: rows between the text's nearest row and the line rows
            res[(mode,key)]=dict(r=r,lab=lab,n=r['a']['unique'],conf=len(r['conf']),on_line=int((Top&ln).sum()),in_rows=int((Top&linerows&~ln).sum()),shared=len(lt&tt))
            print(mode,key,r['a']['unique'],'conf',len(r['conf']),'on line',int((Top&ln).sum()),'in line rows',int((Top&linerows&~ln).sum()),'shared tiles',len(lt&tt))
    pickle.dump(res,open('ana_tight.pkl','wb'))
