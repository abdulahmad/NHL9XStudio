from lib12 import *
BAY=np.array([[0,2],[3,1]])
def pal_rgb(W,slots): return np.array([rgbw(W[s]) for s in slots],np.uint8)
class Part:
    def __init__(s,kind):
        s.kind=kind; s.S=samples(kind); s.A,s.C,s.Cs=shrink(s.S)
        s.thr=.5 if kind=='leaf' else .25
        s.W,s.slots,s.line=(HOMEW,LEAF_SLOTS,'home') if kind=='leaf' else (RINKW,TEXT_SLOTS,'rink')
        s.pal=pal_rgb(s.W,s.slots)
        s.region_thr=.02
        s.default_line=s.line
def target_over_ice(p):
    A=p.A[...,None]; lin=A*p.C+(1-A)*ICE_LIN; return l2s(lin)
def _pal_with_ice(p): return np.vstack([p.pal,ICE[None]])      # last = ice
# ---- 1 snap
def m1(p):
    op=p.A>=p.thr; idx,_=nearest(p.pal,p.Cs); res=p.pal[idx]; return res,op,{}
# ---- 3 floyd-steinberg (linear-light error, OKLab pick), pixels with coverage only
def m3(p):
    pe=_pal_with_ice(p); T=s2l(target_over_ice(p)); reg=p.A>p.region_thr
    drawn=np.zeros((96,128),bool); res=np.zeros((96,128,3),np.uint8)
    pl=s2l(pe)
    for y in range(96):
        for x in range(128):
            if not reg[y,x]: continue
            t=np.clip(T[y,x],0,1); k=int(nearest(pe,l2s(t))[0]); ch=pl[k]; e=t-ch
            if k!=len(pe)-1: drawn[y,x]=True; res[y,x]=pe[k]
            for dx,dy,w in ((1,0,7/16),(-1,1,3/16),(0,1,5/16),(1,1,1/16)):
                xx,yy=x+dx,y+dy
                if 0<=xx<128 and 0<=yy<96 and reg[yy,xx]: T[yy,xx]+=e*w
    return res,drawn,{}
# ---- 4 ordered (2x2 bayer = checkerboard-like)
def m4(p):
    pe=_pal_with_ice(p); T=target_over_ice(p); reg=p.A>p.region_thr
    yy,xx=np.mgrid[0:96,0:128]; off=((BAY[yy%2,xx%2]+.5)/4-.5)*64
    idx,_=nearest(pe,np.clip(T+off[...,None],0,255)); op=reg&(idx!=len(pe)-1)
    return pe[idx],op,{}
# ---- 5 hard edges: majority colour among 8x8 nearest samples (no averaging)
def m5(p):
    k=len(p.pal); n=p.S['n']
    idx,_=nearest(p.pal,p.S['Cn'].reshape(-1,3)); idx=idx.reshape(p.S['An'].shape)
    cls=np.where(p.S['An']>=.5,idx,k)
    h=cls.reshape(96,n,128,n).transpose(0,2,1,3).reshape(96,128,n*n)
    cnt=np.stack([(h==c).sum(-1) for c in range(k+1)],-1); win=cnt.argmax(-1)
    op=win<k; res=p.pal[np.minimum(win,k-1)]; return res,op,{}
# ---- 6 point sample + hammered fills, details >=30%
def m6(p):
    k=len(p.pal); n=p.S['n']
    idx,_=nearest(p.pal,p.S['Cn'].reshape(-1,3)); idx=idx.reshape(p.S['An'].shape)
    cls=np.where(p.S['An']>=.5,idx,k)
    area=np.array([(cls==c).sum() for c in range(k)]); order=[c for c in np.argsort(area) if area[c]>0]  # rarest first = details
    h=cls.reshape(96,n,128,n).transpose(0,2,1,3).reshape(96,128,n*n)
    frac=np.stack([(h==c).mean(-1) for c in range(k)],-1)
    centre=h[...,n//2*n+n//2]
    win=centre.copy()
    for c in order[::-1]:            # apply common first, rare details last so they win
        win=np.where(frac[...,c]>=.30,c,win)
    op=win<k; res=p.pal[np.minimum(win,k-1)]; return res,op,{}
# ---- 7 render at 2x then 2x2 majority
def m7(p):
    k=len(p.pal)
    A2,C2,Cs2=shrink(p.S,f=p.S['n']//2)
    op2=A2>=p.thr; idx,_=nearest(p.pal,Cs2); cls=np.where(op2,idx,k)
    h=cls.reshape(96,2,128,2).transpose(0,2,1,3).reshape(96,128,4)
    A=A2.reshape(96,2,128,2).transpose(0,2,1,3).reshape(96,128,4)
    lin2=(A[...,None]*C2.reshape(96,2,128,2,3).transpose(0,2,1,3,4).reshape(96,128,4,3)+(1-A[...,None])*ICE_LIN).mean(2)
    pe=_pal_with_ice(p); pl=s2lab(pe); ml=lin2lab(lin2)
    win=np.zeros((96,128),int)
    for y in range(96):
        for x in range(128):
            cnt=np.bincount(h[y,x],minlength=k+1); top=np.where(cnt==cnt.max())[0]
            if len(top)>1:
                d=((pl[top]-ml[y,x])**2).sum(-1); top=top[d.argmin():d.argmin()+1]
            win[y,x]=top[0]
    op=win<k; return p.pal[np.minimum(win,k-1)],op,{}
# ---- 8 own 15 colours (median-cut at Genesis levels)
def median_cut(cols,n=15):
    boxes=[cols.astype(float)]
    while len(boxes)<n:
        i=max(range(len(boxes)),key=lambda j:(boxes[j].max(0)-boxes[j].min(0)).max() if len(boxes[j])>1 else -1)
        b=boxes[i]
        if len(b)<2 or (b.max(0)-b.min(0)).max()==0: break
        ch=(b.max(0)-b.min(0)).argmax(); b=b[b[:,ch].argsort()]; m=len(b)//2
        boxes[i:i+1]=[b[:m],b[m:]]
    pal=[snap_levels(b.mean(0)) for b in boxes]
    out=[]
    for c in pal:
        if not any((c==o).all() for o in out): out.append(c)
    return np.array(out,np.uint8)
def m8(p):
    op=p.A>=p.thr; cols=p.Cs[op]
    own=median_cut(cols,15); idx,_=nearest(own,p.Cs)
    return own[idx],op,{'own':own}
# ---- 2 per-tile line pick (team/crowd/rink), by OKLab error over opaque px
def m2(p):
    op=p.A>=p.thr; res=np.zeros((96,128,3),np.uint8); choice={}
    for ty in range(12):
        for tx in range(16):
            sl=(slice(ty*8,ty*8+8),slice(tx*8,tx*8+8)); o=op[sl]
            if p.kind=='leaf': o=o&M[sl]
            if not o.any(): continue
            best=None
            for ln,(num,W) in LINES.items():
                pr=pal_rgb(W,pal_slots(W,ln)); idx,d=nearest(pr,p.Cs[sl][o]); err=d.min(-1).sum()
                if ln==p.default_line: err-=1e-9
                if best is None or err<best[0]: best=(err,ln,pr)
            _,ln,pr=best; choice[(tx,ty)]=ln
            idx,_=nearest(pr,p.Cs[sl]); res[sl]=pr[idx]
    return res,op,{'choice':choice}
METHODS=[('M1','Snap (nearest, OKLab)',m1),('M2','Per-tile line pick (extra)',m2),('M3','Floyd-Steinberg dither',m3),
 ('M4','Ordered / checkerboard dither',m4),('M5','Hard edges (majority colour)',m5),('M6','Point sample, fills hammered',m6),
 ('M7','2x render, 2x2 majority down',m7),('M8','Own 15 colours (median-cut)',m8)]
