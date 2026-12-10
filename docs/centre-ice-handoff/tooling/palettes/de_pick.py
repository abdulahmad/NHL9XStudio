"""python3 de_pick.py <team> : centre-ice dE auto-pick (rink-lock vs team-lock, conversion options) for lock-capable v2 teams.
dE = pixel-weighted CIE76 Lab distance (sRGB->XYZ D65 normalised 0.9505/1.089, 116fy-16, 500(fx-fy), 200(fy-fz)),
the SAME formula as NHL9XStudio lib/pcs-fit.js dEl() (PC-jersey template fallback: cost = sum IW*dE / sum IW). Here the weight is
one per opaque source pixel (native rgba + text composite, alpha>=0.5), area-weighted."""
import sys,os,pickle
T=sys.argv[1]
os.environ['JERSEY_CSV']='/workspace/tor-leaf/palettes/colours_pc_matched.csv'
sys.path.insert(0,'/workspace/tor-leaf/'+T); sys.path.insert(0,'/workspace/tor-leaf/shared')
import importlib,numpy as np
A=importlib.import_module(T+'_run2'); B=importlib.import_module(T+'_build')
def lab(rgb):
    c=np.asarray(rgb,float)/255; l=np.where(c>0.04045,((c+0.055)/1.055)**2.4,c/12.92)
    X=(0.4124*l[...,0]+0.3576*l[...,1]+0.1805*l[...,2])/0.9505; Y=0.2126*l[...,0]+0.7152*l[...,1]+0.0722*l[...,2]; Z=(0.0193*l[...,0]+0.1192*l[...,1]+0.9505*l[...,2])/1.089
    f=lambda t:np.where(t>0.008856,np.cbrt(t),7.787*t+16/116); fx,fy,fz=f(X),f(Y),f(Z)
    return np.stack([116*fy-16,500*(fx-fy),200*(fy-fz)],-1)
def source_view():
    _s=getattr(B,'SCALE',1.0); sx,sy=B.CL.axis_scales(96*_s,76*_s)
    p=B.sample_B(B.S.lrgb,B.S.la,sx,sy,1.0); pt=B.CL.sample_src(B.S.trgb,B.S.ta,sx,sy,1.0)
    ice=B.s2l(B.ICE)[None,None,:]; lin=p.A[...,None]*p.C+(1-p.A[...,None])*ice; lin=pt.A[...,None]*pt.C+(1-pt.A[...,None])*lin
    al=1-(1-p.A)*(1-pt.A)
    return np.round(B.l2s(lin)).astype(np.uint8),al
def dE(out,src,al,mask=None):
    m=al>=0.5
    if mask is not None: m&=mask
    d=np.linalg.norm(lab(out)-lab(src),axis=-1)
    return float(d[m].sum()/m.sum())
OPTS=[('b',0),('d',0),('d',45),('d',25)]
JS={'bos':('home','away','alt1'),'buf':('home','away','alt1','alt2'),'fla':('home','away','alt1'),'nyr':('home','away','alt1','alt2','alt3'),'sj':('home','away','alt1','alt2'),'van':('home','away','alt1','alt2'),'vgk':('home','away','alt1','alt2')}[T]
if __name__=='__main__':
    if os.environ.get('SCALE_OVERRIDE'): B.set_scale(float(os.environ['SCALE_OVERRIDE']))
    SRC,AL=source_view(); res={}
    for j in JS:
        for lk in ('team','rink'):
            for tm,h in OPTS:
                B.HUE_AA=h
                try:
                    r=A.build('team',j,tm,lock=lk)
                    res[(j,lk,tm,h)]=dict(img=r['out'],tiles=r['a']['unique'],conf=len(r['conf']),dE=dE(r['out'],SRC,AL))
                except Exception as e: res[(j,lk,tm,h)]=dict(err=repr(e)[:150])
    pickle.dump(dict(res=res,src=SRC,al=AL),open(f'/workspace/tor-leaf/palettes/de/{T}.pkl','wb'))
    for k,v in res.items(): print(k,v.get('tiles'),round(v.get('dE',-1),2),v.get('conf'),v.get('err',''))
