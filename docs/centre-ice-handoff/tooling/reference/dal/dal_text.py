import sys; sys.path.insert(0,'/workspace/tor-leaf/dal')
import dal_build as AB
from dal_build import *
_TC={}
SYM=False   # element force-mirroring is a tile-saving trick: only when over budget
TEXT_ADJ=dict(mode='keep',k=1.0,shift=0.0,gap=1)
def cov_adj(a,sx,sy,n=16,gain=4.0,kind='d',adj=None):
    adj=adj or TEXT_ADJ
    CY,CX=np.meshgrid((np.arange(96*n)+.5)/n,(np.arange(128*n)+.5)/n,indexing='ij')
    dy=CY-48; dyS=dy
    if adj['mode'] in ('squeeze','shift'):
        a1=3.0; a2=a1+adj['k']*adj['gap']
        t=np.clip((abs(dy)-a1)/(a2-a1),0,1); w=(1-t)**2*(3-2*(1-t))  # 1 near the line, 0 far from it (band a1..a2)
        if adj['mode']=='squeeze':
            inv=a1+(abs(dy)-a1)/adj['k']; dyS=np.where(abs(dy)<a1,dy,np.sign(dy)*(inv*(1-w)+abs(dy)*w))
        else:
            dyS=dy-np.sign(dy)*adj['shift']*w
    Y=CL.SCY+dyS/sy; X=CL.SCX+(CX-64)/sx
    order=3 if kind=='d' else 1
    Ac=map_coordinates(a,[Y-.5,X-.5],order=order,mode='constant'); Ac=np.clip((Ac-0.5)*gain+0.5,0,1) if kind=='d' else Ac
    cov=Ac.reshape(96,n,128,n).mean((1,3))
    return cov
def text_cov(mode,sx,sy,adj=None):
    if mode=='d': return cov_adj(ta_g,sx,sy,kind='d',adj=adj),cov_adj(ta_o,sx,sy,kind='d',adj=adj)
    cg=cov_adj(ta_g,sx,sy,kind='b',adj=adj); co=cov_adj(ta_o,sx,sy,kind='b',adj=adj)
    if mode=='e': cg,co=np.clip(cg*1.6,0,1),np.clip(co*1.6,0,1)
    return cg,co
def text_render(mode,sx,sy,Tg,Pg,To,Po,adj=None):
    from snap import symmetrise_cov
    cg,co=text_cov(mode,sx,sy,adj)
    if SYM: cg,_=symmetrise_cov(cg); co,_=symmetrise_cov(co)
    return AB._quant2(cg,co,Tg,Pg,To,Po)
