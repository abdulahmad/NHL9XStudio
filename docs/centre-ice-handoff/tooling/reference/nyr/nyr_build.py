import sys; sys.path.insert(0,'/workspace/tor-leaf/nyr')
from nyr_pal import *
import chi_lib as CL, nyr_src as S
sys.path.insert(0,'/workspace/tor-leaf/shared'); import rec as _rec
# v2 (NYR: solid line hides the logo under it, nothing to recover; photo only registered for the sheets) logo slivers hidden by the source's cut-out line gap are recovered from the thefaceoff.net centre-ice photo (see shared/rec.py)
_l,_a,REC_INFO,S.photo_reg=_rec.recover(S,'/workspace/tor-leaf/nyr/refs/NYR_tf_3801ea87acaa43afb49e20342cfdad58.jpg','blue')
from aa_lib import ring_cov, aa_pixel, oklab
from scipy.ndimage import map_coordinates, binary_dilation, gaussian_filter

from aa_lib import blend as _blend
_aa_orig=aa_pixel
def aa_pixel(under,circ,pal,cov,lim=0.16):
    """in-palette AA; shades may lie a little further from the under->circle path (0.16 instead of 0.10) when the palette has no closer one"""
    if cov>=0.9: return circ
    tgt=_blend(under,circ,cov); cand=sorted(set(tuple(int(v) for v in c) for c in pal)|{tuple(int(v) for v in under),tuple(int(v) for v in circ)})
    A_=oklab(np.array(under,float)); Bc=oklab(np.array(circ,float)); T=oklab(tgt); seg=Bc-A_; sl=float((seg*seg).sum()); best=None
    for c in cand:
        o=oklab(np.array(c,float)); t=float(np.clip(((o-A_)*seg).sum()/sl,0,1)) if sl>0 else 0
        if float(np.sqrt((((A_+t*seg)-o)**2).sum()))>lim: continue
        d=float(np.sqrt(((o-T)**2).sum()))
        if best is None or d<best[0]: best=(d,c)
    return np.array(best[1],np.uint8)
ADJ=None
NO_CLIP=True   # Abdul: no pixel-saving clipping while under the 113 budget
ICEc=tuple(int(v) for v in ICE)
COV=ring_cov()
# ---------------- source (DET) arrays
yy_,xx_=np.mgrid[0:130,0:164]
_ei2=((xx_+.5-CL.SCX)/56.7)**2+((yy_+.5-CL.SCY)/45.3)**2    # inner edge of the light grey-blue rim ring (about 2.8 source px thick); blue band + white lettering + shield stay in the logo
_eo2=((xx_+.5-CL.SCX)/59.07)**2+((yy_+.5-CL.SCY)/47.22)**2
_dot=np.zeros((130,164),bool)
logo_a=np.where((_ei2<=1.06)&~_dot,S.la,0)
ta_o=np.zeros_like(S.ta); ta_g=np.zeros_like(S.ta)       # NYR has no arena text layers
KEY=dict(logo=(45,84,135),ring=(155,175,186),grey=(45,84,135),orange=(220,60,70))
G0,G1=60.7,69.2          # source gap rows (hollow line) -> canvas rows 45..51
SCALE=1.0     # ladder step 3: scale the whole team-mode composition (logo + ring + text) down when over the 113 budget
def ring_covs(rink=False):
    return ring_cov(outer=(43.0,34.0),inner=(41.27,32.6)) if rink else ring_cov(outer=(48*SCALE,38*SCALE),inner=(46.07*SCALE,36.45*SCALE))
BCOV=ring_covs(False)
def set_scale(s):
    global SCALE,BCOV
    SCALE=s; BCOV=ring_covs(False)
def sample_B(rgb,a,sx,sy,su=1.0):
    """Variant B sampling: piecewise-linear canvas->source Y so that the source hollow-line gap (rows 60.7-69.2) lands exactly on canvas rows 45-51; same X scale"""
    CY,CX=CL.grid()
    Y=CL.SCY+(CY-48)/(sy*su)      # v2: straight mapping, the gap is recovered from the photo (no Variant B remap)
    X=CL.SCX+(CX-64)/(sx*su)
    Pm=CL.s2l(rgb)*a[...,None]; idx=[Y-.5,X-.5]
    Pc=np.stack([map_coordinates(Pm[...,c],idx,order=1,mode='constant') for c in range(3)],-1)
    Ac=map_coordinates(a,idx,order=1,mode='constant')
    p=CL.P(); p.A,p.C,p.Cs=CL.shrink(dict(P=Pc,A=Ac,n=8)); p.region_thr=.02
    return p
# ---------------- palette decisions
OKD,OKH=0.10,20
def score(W,c):
    d,s,q=nearest_slot(W,c); L,C,h=lch(c); L2,C2,h2=lch(q)
    hd=hdiff(h,h2) if C>.03 and C2>.03 else None
    return d,hd,s,q
def good(d,hd): return d<=OKD and (hd is None or hd<=OKH)
NEUTRAL_C=0.03
def score_n(W,c,neutral):
    """like score(); when the source colour is neutral, chromatic slots are penalised (a grey must stay grey)"""
    if not neutral: return score(W,c)
    best=None; o1=oklab(np.array(c,float))
    for s,q in enumerate(cols(W)):
        if s==0: continue
        dE=float(np.sqrt(((oklab(np.array(q,float))-o1)**2).sum())); L2,C2,h2=lch(q)
        d=dE+3.0*max(0.0,C2-0.02)
        if best is None or d<best[0]: best=(d,None,s,q)
    return best
def decide(start,Wj,elements=('logo','ring','grey','orange')):
    """returns {element:(palette, step, note)}; start = 'team' (team-mode row) or 'rink' (rink-mode row)"""
    Ws={'team':Wj,'rink':RINKW}; other='rink' if start=='team' else 'team'; out={}
    for e in elements:
        c=KEY[e]; neutral=lch(c)[1]<NEUTRAL_C; ds=score_n(Ws[start],c,neutral); do=score_n(Ws[other],c,neutral)
        t='' if not neutral else ' [neutral source]'
        if good(ds[0],ds[1]): out[e]=(start,1,f'{start} slot {ds[2]} {ds[3]} d={ds[0]:.3f}'+('' if ds[1] is None else f' hue{ds[1]:.0f}')+t)
        elif good(do[0],do[1]) or do[0]<0.8*ds[0]:
            out[e]=(other,2 if start=='team' else 3,f'{start} best slot {ds[2]} {ds[3]} d={ds[0]:.3f}'+('' if ds[1] is None else f' hue{ds[1]:.0f}')+f' -> {other} slot {do[2]} {do[3]} d={do[0]:.3f}'+('' if do[1] is None else f' hue{do[1]:.0f}')+t)
        else: out[e]=(start,1,f'{start} best slot {ds[2]} {ds[3]} d={ds[0]:.3f} (no better slot in {other}: accept + dither)'+t)
    return out
def pick_slots(W,a,rgb,cap=8,min_share=0.02):
    """logo slots by usage: nearest hue-aware slot for each opaque logo pixel"""
    cl=cols(W); m=a>0.5; px=rgb[m].astype(int); keys,cnt=np.unique(px//8*8,axis=0,return_counts=True)
    use={}
    for k,n in zip(keys,cnt):
        d,s,q=nearest_slot(W,tuple(int(v) for v in k)+()) if False else nearest_slot(W,tuple(int(v) for v in k+4))
        # equal colours share the lowest slot index
        s0=min(i for i,c in enumerate(cl) if c==q and i!=0); use[s0]=use.get(s0,0)+n
    tot=sum(use.values()); keep=[s for s,n in sorted(use.items(),key=lambda t:-t[1]) if n/tot>=min_share][:cap]
    return sorted(keep),{s:round(n/tot,3) for s,n in use.items()}
# ---------------- renderers
import methods12 as _M12
_pal_with_ice=_M12._pal_with_ice; target_over_ice=_M12.target_over_ice; BAY=_M12.BAY
from lib12 import nearest
def m4n(p,tol=30.0):
    """ordered dither as m4, but flat areas that already sit on a palette colour (squared Lab distance <= tol) are not dithered"""
    pe=_pal_with_ice(p); T=target_over_ice(p); reg=p.A>p.region_thr
    yy,xx=np.mgrid[0:96,0:128]; off=((BAY[yy%2,xx%2]+.5)/4-.5)*64
    i0,d=nearest(pe,T); d0=d.min(-1)
    idx,_=nearest(pe,np.clip(T+off[...,None],0,255)); idx=np.where(d0<=tol,i0,idx)
    # opaque logo px never fall to ice just because ice is Lab-close (white fill would look transparent): use the plain-RGB nearest palette colour for them
    pr=np.asarray(pe,float); dr=((T[...,None,:]-pr)**2).sum(-1); dr[...,-1]=1e12; irgb=dr.argmin(-1); solid=(p.A>0.5)   # v2: nearest NON-ice colour (ice is the last entry)
    idx=np.where(solid&(idx==len(pe)-1),irgb,idx); op=reg&(idx!=len(pe)-1)
    return pe[idx],op,{}
def render_logo(W,slots,sx,sy,su=1.0):
    p=sample_B(S.lrgb,logo_a,sx,sy,su); p.pal=pal_rgb(W,slots); r,o,_=m4n(p); return r,o
def cov16(a,sx,sy,n=16,gain=4.0):
    CY,CX=np.meshgrid((np.arange(96*n)+.5)/n,(np.arange(128*n)+.5)/n,indexing='ij')
    X=CL.SCX+(CX-64)/sx; Y=CL.SCY+(CY-48)/sy
    Ac=map_coordinates(a,[Y-.5,X-.5],order=3,mode='constant'); Ac=np.clip((Ac-0.5)*gain+0.5,0,1)
    return Ac.reshape(96,n,128,n).mean((1,3))
HUE_AA=45.0   # orange-text AA shades must be within this many degrees of the text hue (default 45, Abdul/DET)
def _hue_ok(c,T,lim):
    L1,C1,h1=lch(tuple(int(v) for v in T)); L2,C2,h2=lch(tuple(int(v) for v in c))
    if C2<0.04: return False
    return hdiff(h1,h2)<=lim
def _quant2(cg,co,Tg,Pg,To,Po):
    res=np.zeros((96,128,3),np.uint8); dr=np.zeros((96,128),bool); global LAST_ORANGE
    LAST_ORANGE=np.zeros((96,128),bool)
    for y,x in zip(*np.where((cg>0.08)|(co>0.08))):
        if co[y,x]>=cg[y,x]: c,T,Pl,isO=co[y,x],To,Po,True
        else: c,T,Pl,isO=cg[y,x],Tg,Pg,False
        if isO and HUE_AA>0:
            Pl=[q for q in Pl if tuple(int(v) for v in q) in (ICEc,tuple(int(v) for v in T)) or _hue_ok(q,T,HUE_AA)]
        col=aa_pixel(ICE,np.array(T,np.uint8),Pl,c)
        if tuple(col)!=ICEc: res[y,x]=col; dr[y,x]=True; LAST_ORANGE[y,x]=isO
    return res,dr
def text_cov(mode,sx,sy):
    if mode=='d': return cov16(ta_g,sx,sy),cov16(ta_o,sx,sy)       # (d) 16x bicubic re-contoured
    cg=CL.sample_src(S.trgb,ta_g,sx,sy,1.0).A; co=CL.sample_src(S.trgb,ta_o,sx,sy,1.0).A   # (b) 8x area-average + unsharp
    if mode=='e': cg,co=np.clip(cg*1.6,0,1),np.clip(co*1.6,0,1)    # (e) bolder
    return cg,co
def text_render(mode,sx,sy,Tg,Pg,To,Po):
    from snap import symmetrise_cov
    cg,co=text_cov(mode,sx,sy); cg,_=symmetrise_cov(cg); co,_=symmetrise_cov(co); return _quant2(cg,co,Tg,Pg,To,Po)
# ---------------- composition
def tile_roles(masks):
    r={}
    for ty in range(12):
        for tx in range(16):
            sl=(slice(ty*8,ty*8+8),slice(tx*8,tx*8+8)); s={k:int(m[sl].sum()) for k,m in masks.items() if m[sl].any()}
            if s: r[(tx,ty)]=s
    return r
def conflicts(out,tp,PL):
    bad=[]
    for (tx,ty),pn in tp.items():
        sl=(slice(ty*8,ty*8+8),slice(tx*8,tx*8+8)); t=out[sl].astype(int); dr=(t!=base[sl].astype(int)).any(-1)
        cs={tuple(int(v) for v in c) for c in t[dr].reshape(-1,3)}-set(PL[pn])
        if cs: bad.append(((tx,ty),pn,sorted(cs)))
    return bad
A1_WANT={'g':(206,206,206),'p':(206,144,144),'L':(206,144,144),'D':(172,116,116)}
def a1_colours(W):
    if W is RINKW:   # rink palette has the in-game line colours exactly: light red / dark red rails, white-grey dashes
        return {'g':(206,206,206),'p':(206,172,172),'L':(255,144,144),'D':(206,87,116)}
    return {n:tuple(nearest_slot(W,c)[2]) for n,c in A1_WANT.items()}
_NAME={(206,206,206):'g',(206,172,172):'p',(255,144,144):'L',(206,87,116):'D'}
def _stock(y,x):
    """stock patterned line pixel (name or None=hole/undefined); the stock base has pockets cleared at the logo region, so fill them from the same phase (period 8) a whole number of periods away"""
    for k in range(0,12):
        for xx in ((x-8*k,x+8*k) if k else (x,)):
            c=tuple(int(v) for v in base[y,xx]) if 0<=xx<128 else None
            if c in _NAME: return _NAME[c]
    return None
_SRCROW={45:45,46:46,47:46,48:49,49:49,50:50}
def draw_a1(out,mask,A1c):
    """NYR v2: the real line is SOLID red with white (ice) 2x2 squares over the whole circle (thefaceoff photo): draw the stock patterned line rows 45-50 over everything; squares at x%8 in (7,0) on rows 47-48 are ice"""
    for y,ry in _SRCROW.items():
        for x in np.where(mask[ry])[0]:
            if y in (47,48) and x%8 in (7,0): out[y,x]=ICE; continue
            n=_stock(y,x); out[y,x]=A1c[n] if n else ICE
GAP=lambda dy: np.clip((abs(dy)-1.2)/1.6,0,1)**2*(3-2*np.clip((abs(dy)-1.2)/1.6,0,1))/np.clip((abs(dy)-1.2)/1.6,1e-9,1)**2 if False else None
def gapfac():
    y=np.arange(96)+.5-48; t=np.clip((abs(y)-1.2)/1.6,0,1); g=t*t*(3-2*t); return np.repeat(g[:,None],128,1)
GF=np.ones((96,128))     # v2: ring is continuous through the hollow rows
def build_team(jersey,dec,text_mode='d',logo_slots=None):
    W=JER[jersey]; PL={'team':cols(W),'rink':cols(RINKW)}; PW={'team':W,'rink':RINKW}
    sx,sy=CL.axis_scales(96*SCALE,76*SCALE)
    lp=dec['logo'][0]; slots=logo_slots or pick_slots(PW[lp],logo_a,S.lrgb)[0]
    Lres,Lop=render_logo(PW[lp],slots,sx,sy)
    D,dropped,depth,spx=drop_tiles(Lop)
    if NO_CLIP: D=tiles_of(Lop)|LINE_TILES; dropped=[]; depth=0; spx=0
    Dm=tmask(D)
    gp,op_=dec['grey'][0],dec['orange'][0]
    Tg=nearest_slot(PW[gp],KEY['grey'])[2]; To=nearest_slot(PW[op_],KEY['orange'])[2]
    Tres,Top=AT.text_render(text_mode,sx,sy,Tg,PL[gp],To,PL[op_],ADJ)
    out=base.copy(); out[RING]=ICE; out[Dm]=ICE
    ld=Lop&Dm; out[ld]=Lres[ld]
    srcdot=ld&DOT; srcdot_col=out[srcdot].copy()
    A1c=a1_colours(W); ln=line_px(16,112); draw_a1(out,ln,A1c)
    dotc=(tuple(int(v) for v in rgbw(RINKW[11])) if W is RINKW else nearest_slot(W,(87,144,172))[2]); out[DOT]=dotc      # v2: the stock dot is drawn over the recovered logo
    ringcov=BCOV*GF; ringm=ringcov>0.03
    tgrey=np.zeros((96,128),bool); tor=np.zeros((96,128),bool)
    tor=LAST_ORANGE.copy(); tgrey=Top&~tor
    masks=dict(line=ln|DOT,logo=ld,text=Top,ring=ringm&~Top)
    roles=tile_roles(masks); tp={}
    for t,s in roles.items():
        if 'line' in s: tp[t]='team'
        elif 'logo' in s: tp[t]=lp
        elif 'text' in s:
            gcount=int(tgrey[t[1]*8:t[1]*8+8,t[0]*8:t[0]*8+8].sum()); ocount=int(tor[t[1]*8:t[1]*8+8,t[0]*8:t[0]*8+8].sum())
            tp[t]=gp if gcount>=ocount else op_
        else: tp[t]=dec['ring'][0]
    rp=dec['ring'][0]; ringc=nearest_slot(PW[rp],KEY['ring'])[2]; subs={}
    for y,x in zip(*np.where(ringm)):
        if Top[y,x] or DOT[y,x] or (45<=y<=50 and ln[y,x]): continue   # v2: the solid line is above the ring
        t=(x//8,y//8); tpn=tp[t]
        c=ringc
        if tpn!=rp:
            q=nearest_slot(PW[tpn],KEY['ring'],exclude=(0,))[2]; c=q; subs[t]=(tpn,tuple(int(v) for v in q))
        out[y,x]=aa_pixel(out[y,x],np.array(c,np.uint8),PL[tpn],ringcov[y,x])
    out[Top]=Tres[Top]
    fl=dict(leaf=ld,line=ln,ring=masks['ring'],text=Top)
    a=analyse(out,D|LINE_TILES,fl); cf=conflicts(out,tp,PL)
    return dict(fl=fl,out=out,a=a,conf=cf,subs=subs,tp=tp,logo_slots=slots,Tg=Tg,To=To,A1c=A1c,dotc=dotc,clip=dict(depth=depth,spill=spx,dropped=len(dropped)),
                text_mode=text_mode,dec=dec,Lop=Lop,Top=Top,ring_px=int(ringm.sum()),logo_tiles=len(D-LINE_TILES))
def orangeish(c): return int(c[0])>int(c[2])+40

def build_rink(dec,text_mode='d',jersey='home',S_logo=1.0):
    W=JER[jersey]; PL={'team':cols(W),'rink':cols(RINKW)}; PW={'team':W,'rink':RINKW}
    rsx,rsy=CL.axis_scales(86,68)
    lp=dec['logo'][0]; slots=pick_slots(PW[lp],logo_a,S.lrgb)[0]
    Lres,Lop=render_logo(PW[lp],slots,rsx,rsy,S_logo)
    gp,op_=dec['grey'][0],dec['orange'][0]
    Tg=nearest_slot(PW[gp],KEY['grey'])[2]; To=nearest_slot(PW[op_],KEY['orange'])[2]
    Tres,Top=AT.text_render(text_mode,rsx,rsy,Tg,PL[gp],To,PL[op_],ADJ)
    out=base.copy(); out[M]=ICE; out[RING]=ICE; d=Lop; out[d]=Lres[d]
    gap=RING.copy(); gap[:]=False        # v2: ring continues through the hollow rows
    ln=np.zeros((96,128),bool)
    for y in LINE_ROWS: ln[y]=M[y]
    A1c=a1_colours(RINKW); draw_a1(out,ln,A1c)
    dotc=nearest_slot(RINKW,(53,82,206))[2] if False else tuple(int(v) for v in rgbw(RINKW[11])); out[DOT]=dotc
    out[Top]=Tres[Top]
    tgrey=np.zeros((96,128),bool); tor=np.zeros((96,128),bool)
    tor=LAST_ORANGE.copy(); tgrey=Top&~tor
    masks=dict(line=ln|DOT,logo=d,text=Top,ring=RING&~gap)
    tp={}
    for t,s in tile_roles(dict(logo=d,tg=tgrey,to=tor,ring=RING,line=ln|DOT)).items():
        tp[t]='team' if (set(s)=={'to'} or ('to' in s and not ({'tg','logo'}&set(s)) )) and op_=='team' else 'rink'
    # a tile that mixes orange text with rink-palette content stays a conflict (reported)
    fl=dict(leaf=d,line=ln,ring=RING&~gap,text=Top)
    a=analyse(out,set(tiles_of(M))|tiles_of(RING)|tiles_of(Lop),fl); cf=conflicts(out,tp,PL)
    distM=ndi.distance_transform_cdt(~M,metric='taxicab'); sp=Lop&~M
    return dict(fl=fl,out=out,a=a,conf=cf,tp=tp,logo_slots=slots,Tg=Tg,To=To,A1c=A1c,dotc=dotc,Lop=Lop,Top=Top,dec=dec,text_mode=text_mode,
                clip=dict(spill=int(sp.sum()),depth=int(distM[sp].max()) if sp.any() else 0))
import nyr_text as AT

def fix_text_aa(out,tp,PL,Top,Tg,To,gp,op_):
    """AA shades of text must come from the tile's own palette (divide): re-pick intermediate shades per tile palette"""
    out=out.copy(); fixed=[]
    orng=LAST_ORANGE
    for (tx,ty),pn in tp.items():
        sl=(slice(ty*8,ty*8+8),slice(tx*8,tx*8+8)); pal=set(PL[pn])
        for y,x in zip(*np.where(Top[sl])):
            c=tuple(int(v) for v in out[sl][y,x])
            if c in pal: continue
            isO=orng[sl][y,x]; T=To if isO else Tg; srcp=op_ if isO else gp
            if tuple(T)==c: continue          # a solid text colour in the wrong palette: real conflict, report
            best=min(PL[pn],key=lambda q: float(((oklab(np.array(q,float))-oklab(np.array(c,float)))**2).sum()))
            out[sl][y,x]=best; fixed.append(((tx,ty),c,tuple(int(v) for v in out[sl][y,x])))
    return out,fixed

