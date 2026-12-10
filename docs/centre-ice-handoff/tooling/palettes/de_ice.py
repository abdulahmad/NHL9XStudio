"""python3 de_ice.py : ice-as-fallback option. White source pixels (opaque, near-white: Lab L>=85, chroma<12) become transparent (ice shows) under cyan ice
(stock (144,255,255)) or white ice. Same dE as de_pick.py. Tiles = normal build tiles + (tile-class delta of a simple counter: ice-only tiles skipped,
H/V flip dedupe), an estimate. Penalty PEN is added to the ice score so ice only wins when clearly better."""
import pickle,os,numpy as np,sys
sys.path.insert(0,'/workspace/tor-leaf/palettes'); from de_pick_core import lab,dE
D='/workspace/tor-leaf/palettes/de/'; CY=np.array((144,255,255),np.uint8); WH=np.array((255,255,255),np.uint8)
def classes(out,ice):
    s=set()
    for ty in range(12):
        for tx in range(16):
            t=out[ty*8:ty*8+8,tx*8:tx*8+8]
            if (t==ice).all(): continue
            s.add(min(x.tobytes() for x in (t,t[::-1],t[:,::-1],t[::-1,::-1])))
    return len(s)
def ice_img(out,wm,setting):
    o=out.copy(); ice=CY if setting=='cyan' else WH
    if setting=='white': o[(out==CY).all(-1)]=WH
    o[wm]=ice; return o
res={}
for t in ('bos','buf','fla','nyr','sj','van','vgk','ana','dal','det'):
    p=D+t+'.pkl'
    if not os.path.exists(p): continue
    P=pickle.load(open(p,'rb')); R=P['res']; src=P['src']; al=P['al']
    L=lab(src); wm=(al>=0.5)&(L[...,0]>=85)&(np.hypot(L[...,1],L[...,2])<12)
    for k,v in R.items():
        if 'img' not in v: continue
        # default option only
        dopt=('d',45) if t in ('bos','buf','fla','nyr','sj','van','vgk','det') else ('d',0)
        if (k[2],k[3])!=dopt: continue
        base=classes(v['img'],CY)
        for s in ('cyan','white'):
            io=ice_img(v['img'],wm,s); ice=CY if s=='cyan' else WH
            res[(t,k[0],k[1],s)]=dict(img=io,dE=dE(io,src,al),tiles=v['tiles']+classes(io,ice)-(base if s=='cyan' else classes(ice_img(v['img'],np.zeros_like(wm),'white'),WH)),ndiff=int(((io!=v['img']).any(-1)&(al>=0.5)).sum()),normal_dE=v['dE'],normal_tiles=v['tiles'],white_px=int(wm.sum()))
pickle.dump(res,open(D+'ice.pkl','wb')); print(len(res))
