import json
from v3depth2 import *
from pal3 import *
crest={(tx,ty) for tx in range(5,11) for ty in range(4,8)}
S,OXX,OYY=.14,38,48.0
HR=HOMERGB
def leaf_idx(veined):
    f=build(veined,S,S,OXX,OYY)
    g=f.copy();g[~M]=0;g[RING&M]=0
    return g
# v3 class -> home-line slot  (0 ice,1 letters,2 fill,3 halo,5/6 veined shades)
FLAT_MAP={0:0,1:10,2:3,3:13}
VEIN_MAP={0:0,1:10,2:3,3:2,5:13,6:13}      # veined: fill navy, veins dark navy, halo black
def leaf_rgb(veined):
    g=leaf_idx(veined);mp=VEIN_MAP if veined else FLAT_MAP
    out=np.zeros(g.shape+(3,),np.uint8)
    for k,s in mp.items(): out[g==k]=HR[s]
    # ring px (inside mask) stay as in the stock base
    out[RING&M]=base[RING&M]
    return out,g
REP=np.array(Image.open('/workspace/tor-leaf/abdul-refs/red-line-repeat.png').convert('RGB')).astype(int)
lv={146:144,182:172,219:206,73:87,109:116,255:255}
REP=np.vectorize(lambda v:lv[v])(REP)
def cellname(c):
    c=tuple(c)
    return {(206,206,206):'g',(206,172,172):'p',(255,144,144):'L',(206,87,116):'D',(144,255,255):'.'}[c]
REPN=[[cellname(p) for p in row] for row in REP.tolist()]
SH=3
def line_rgb(spec):
    """spec: dict name->rgb for g,p,L,D ; returns {(y,x):rgb} for rows 45,46,49,50 or {}"""
    d={}
    if spec is None: return d
    for y,ry in ((45,0),(46,1),(49,4),(50,5)):
        for x in np.where(M[y])[0]:
            d[(y,x)]=spec[REPN[ry][(x+SH)%8]]
    return d
G10=HR[10];P6=HR[6];P7=HR[7];G9=HR[9]
L_EX=(255,144,144);D_EX=(206,87,116);P_EX=(206,172,172)
OPTS={
 'a1':('A1 dither: stock pattern, nearest home-line colours',dict(g=G10,p=G9,L=P6,D=P7),[0,3,13,10,9,6,7],0),
 'a2':('A2 dither: red row dithered, edge row solid grey',dict(g=G10,p=G10,L=P6,D=P7),[0,3,13,10,6,7],0),
 'b1':('B1 solid light pink-red (slot 6, $088C)',dict(g=G10,p=G10,L=P6,D=P6),[0,3,13,10,6],0),
 'b2':('B2 solid dusty red (slot 7, $066A)',dict(g=G10,p=G10,L=P7,D=P7),[0,3,13,10,7],0),
 'c1':('C1 exact stock pattern: needs 3 EXTRA slots',dict(g=G10,p=P_EX,L=L_EX,D=D_EX),[0,3,13,10],3),
 'c2':('C2 exact reds, grey edge row: needs 2 EXTRA slots',dict(g=G10,p=G9,L=L_EX,D=D_EX),[0,3,13,10,9],2),
 'd':('D transparent: no line drawn over the leaf',None,[0,3,13,10],0),
}
def compose(veined,key):
    lr,g=leaf_rgb(veined)
    out=base.copy();out[M]=lr[M]
    ld=line_rgb(OPTS[key][1])
    for (y,x),c in ld.items(): out[y,x]=c
    # d: rows 45-50 inside mask: leaf shows through; where no leaf it is ice cyan (tile is replaced)
    return out,ld
def colours_used(out):
    sub=out[M];u=np.unique(sub.reshape(-1,3),axis=0)
    return [tuple(int(v) for v in c) for c in u]
