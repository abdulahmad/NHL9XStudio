import sys; sys.path.insert(0,'/workspace/tor-leaf/det')
import det_build as AB
from det_build import *
_TC={}
SYM=False   # text rot180 force-mirror is a tile-saving trick: only when over budget
TEXT_ADJ=dict(mode='keep',k=1.0,shift=0.0,gap=1)
def cov_adj(a,sx,sy,n=16,gain=4.0,kind='d',adj=None):
    adj=adj or TEXT_ADJ
    CY,CX=np.meshgrid((np.arange(96*n)+.5)/n,(np.arange(128*n)+.5)/n,indexing='ij')
    dy=CY-48; dyS=dy; dxS=CX-64
    if adj['mode']=='squeeze':
        # tangential squeeze about each arc's centre (top arc 90 deg, bottom arc -90 deg): the text stays on the circle's curve
        ax=59.07*sx; ay=47.22*sy; ux=(CX-64)/ax; uy=-(CY-48)/ay
        th=np.arctan2(uy,ux); cen=np.where(th>=0,np.pi/2,-np.pi/2); ths=cen+(th-cen)/adj['k']; rho=np.hypot(ux,uy)
        dxS=rho*ax*np.cos(ths); dyS=-rho*ay*np.sin(ths)
        valid=np.where(th>=0,(ths<=np.pi)&(ths>=0),(ths>=-np.pi)&(ths<=0))   # never sample across the side cut (the line): text from the other half would smear in
    elif adj['mode']=='shift':
        a1=3.0; a2=a1+adj['k']*adj['gap']
        t=np.clip((abs(dy)-a1)/(a2-a1),0,1); w=(1-t)**2*(3-2*(1-t))
        dyS=dy-np.sign(dy)*adj['shift']*w     # plain vertical nudge (off by default, not curve-following)
    Y=CL.SCY+dyS/sy; X=CL.SCX+dxS/sx
    order=3 if kind=='d' else 1
    Ac=map_coordinates(a,[Y-.5,X-.5],order=order,mode='constant'); Ac=np.clip((Ac-0.5)*gain+0.5,0,1) if kind=='d' else Ac
    if adj['mode']=='squeeze': Ac=Ac*valid.reshape(Ac.shape)
    cov=Ac.reshape(96,n,128,n).mean((1,3))
    return cov
SHARP={}   # mode -> dict(thr=.., gain=.., kind=..)  sharper text variants (hard edges, no in-between AA shades)
def text_cov(mode,sx,sy,adj=None):
    if mode in SHARP:
        p=SHARP[mode]; cg=cov_adj(ta_g,sx,sy,n=p.get('n',16),gain=p.get('gain',4.0),kind=p.get('kind','d'),adj=adj); co=cov_adj(ta_o,sx,sy,n=p.get('n',16),gain=p.get('gain',4.0),kind=p.get('kind','d'),adj=adj)
        t=p['thr']; cg=np.where(cg>=t,1.0,0.0) if p.get('hard',True) else cg; co=np.where(co>=t,1.0,0.0) if p.get('hard',True) else co
        return cg,co
    if mode=='d': return cov_adj(ta_g,sx,sy,kind='d',adj=adj),cov_adj(ta_o,sx,sy,kind='d',adj=adj)
    cg=cov_adj(ta_g,sx,sy,kind='b',adj=adj); co=cov_adj(ta_o,sx,sy,kind='b',adj=adj)
    if mode=='e': cg,co=np.clip(cg*1.6,0,1),np.clip(co*1.6,0,1)
    return cg,co
def text_render(mode,sx,sy,Tg,Pg,To,Po,adj=None):
    from snap import symmetrise_cov
    cg,co=text_cov(mode,sx,sy,adj); 
    if SYM: cg,_=symmetrise_cov(cg); co,_=symmetrise_cov(co)
    return AB._quant2(cg,co,Tg,Pg,To,Po)
