import numpy as np
def variants(t):
    return [('id',t),('H',t[:,::-1]),('V',t[::-1]),('HV',t[::-1,::-1])]
def counterpart(pos):
    tx,ty=pos; return {'LR':(15-tx,ty),'UD':(tx,11-ty),'R180':(15-tx,11-ty)}
def snap_tiles(out,tp,keep,roles,tau=3,skip_roles=('leaf',),base=None):
    """Force near-identical tiles to exact flips of an earlier tile (same palette, <=tau differing pixels).
    out: 96x128x3 canvas (modified copy returned); keep: set of drawn tile positions; roles: {pos:role}.
    returns new canvas and a list of snaps."""
    out=out.copy(); order=sorted(keep,key=lambda p:(p[1],p[0])); reps=[]; snaps=[]; cand_logo=[]
    for pos in order:
        sl=(slice(pos[1]*8,pos[1]*8+8),slice(pos[0]*8,pos[0]*8+8)); t=out[sl].copy()
        best=None
        for rp,rt in reps:
            if tp.get(rp)!=tp.get(pos): continue
            for fn,ft in variants(rt):
                m=int((t!=ft).any(-1).sum())
                if best is None or m<best[0]: best=(m,rp,fn,ft)
        if best is not None and best[0]<=tau:
            m,rp,fn,ft=best
            if m==0: continue                              # already an exact flip: nothing to do
            if roles.get(pos) in skip_roles: cand_logo.append((pos,rp,fn,m)); reps.append((pos,t)); continue
            kind=[k for k,c in counterpart(pos).items() if c==rp]
            out[sl]=ft; snaps.append(dict(tile=pos,rep=rp,flip=fn,changed_px=m,role=roles.get(pos),sym=(kind[0] if kind else 'general')))
        else: reps.append((pos,t))
    return out,snaps,cand_logo
def tile_roles_from_flags(flags,keep):
    r={}
    for pos in keep:
        sl=(slice(pos[1]*8,pos[1]*8+8),slice(pos[0]*8,pos[0]*8+8)); fl={k:bool(v[sl].any()) for k,v in flags.items()}
        r[pos]='leaf' if fl.get('leaf') else 'text' if fl.get('text') else 'ring' if fl.get('ring') else 'line' if fl.get('line') else 'other'
    return r
def element_symmetry(a,cx_canvas=64.0,cy_canvas=48.0):
    """IoU of a coverage map with its LR / UD / rot180 mirror about the canvas centre"""
    iou=lambda x,y: float(np.minimum(x,y).sum()/max(np.maximum(x,y).sum(),1e-9))
    return dict(LR=iou(a,a[:,::-1]),UD=iou(a,a[::-1]),R180=iou(a,a[::-1,::-1]))

from scipy.ndimage import gaussian_filter
def symmetrise_cov(a,ops=('LR','UD','R180'),theta=0.85,sigma=4.0,min_cov=0.05):
    """Element-level forced mirroring: where the coverage map is locally near-identical (similarity >= theta) to its mirror
    about the canvas axes, replace both by their average so the two halves become exact mirrors (tiles then reuse via flip bits).
    returns (new coverage, {op: number of pixels snapped})"""
    a=a.copy(); info={}
    for op in ops:
        m={'LR':a[:,::-1],'UD':a[::-1],'R180':a[::-1,::-1]}[op]
        num=gaussian_filter(np.minimum(a,m),sigma); den=gaussian_filter(np.maximum(a,m),sigma)
        sim=np.where(den>1e-4,num/np.maximum(den,1e-4),0)
        sel=(np.maximum(a,m)>min_cov)&(sim>=theta)&(np.abs(a-m)>1e-6)
        info[op]=int(sel.sum()); a=np.where(sel,(a+m)/2,a)
    return a,info
