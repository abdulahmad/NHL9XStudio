import sys; sys.path.insert(0,'/workspace/tor-leaf/v15')
from lib15 import *
from scipy.ndimage import binary_dilation
CHI_HOME=words('0EE8 0222 0000 0000 0200 0222 088C 066A 0CCC 0CCC 0000 0008 022A 0004 048C 0A84')
B='/workspace/centre-ice-diag/studio/leagues/current/art/ice/big/'
# source circle (outer/inner) continuous coords, measured
SO=dict(L=22.98,R=141.12,T=17.71,B=112.15)
SCX=(SO['L']+SO['R'])/2; SCY=(SO['T']+SO['B'])/2
SOW=SO['R']-SO['L']; SOH=SO['B']-SO['T']
def src_rgba(path):
    c=np.array(Image.open(path).convert('RGBA')).astype(float); return c[...,3]/255, c[...,:3]
la,lrgb=src_rgba(B+'CHI.png')
ta,trgb=src_rgba(B+'text/CHI.png')
yy,xx=np.mgrid[0:130,0:164]
eo=((xx+.5-SCX)/59.07)**2+((yy+.5-SCY)/47.22)**2
ei=((xx+.5-SCX)/56.9)**2+((yy+.5-SCY)/45.5)**2
ringband=binary_dilation((eo<=1.02)&(ei>=0.98),iterations=1)
logo_a=np.where(ringband,0,la)
def grid():
    n=8; return np.meshgrid((np.arange(96*n)+.5)/n,(np.arange(128*n)+.5)/n,indexing='ij')
def axis_scales(TW,TH): return TW/SOW, TH/SOH
def sample_src(rgb,a,sx,sy,s_uni=1.0,top_only=False):
    """canvas -> source: S = SC + (C-64|48)/(s*scale). returns Part-like"""
    CY,CX=grid()
    X=SCX+(CX-64)/(sx*s_uni); Y=SCY+(CY-48)/(sy*s_uni)
    Pm=s2l(rgb)*a[...,None]; idx=[Y-.5,X-.5]
    Pc=np.stack([map_coordinates(Pm[...,c],idx,order=1,mode='constant') for c in range(3)],-1)
    Ac=map_coordinates(a,idx,order=1,mode='constant')
    if top_only: Ac[384:]=0; Pc[384:]=0
    p=P(); p.A,p.C,p.Cs=shrink(dict(P=Pc,A=Ac,n=8)); p.region_thr=.02
    return p
