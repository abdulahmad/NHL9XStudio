import numpy as np
def lab(rgb):
    c=np.asarray(rgb,float)/255; l=np.where(c>0.04045,((c+0.055)/1.055)**2.4,c/12.92)
    X=(0.4124*l[...,0]+0.3576*l[...,1]+0.1805*l[...,2])/0.9505; Y=0.2126*l[...,0]+0.7152*l[...,1]+0.0722*l[...,2]; Z=(0.0193*l[...,0]+0.1192*l[...,1]+0.9505*l[...,2])/1.089
    f=lambda t:np.where(t>0.008856,np.cbrt(t),7.787*t+16/116); fx,fy,fz=f(X),f(Y),f(Z)
    return np.stack([116*fy-16,500*(fx-fy),200*(fy-fz)],-1)
def dE(out,src,al,mask=None):
    m=al>=0.5
    if mask is not None: m&=mask
    d=np.linalg.norm(lab(out)-lab(src),axis=-1)
    return float(d[m].sum()/m.sum())
