import sys; sys.path.insert(0,'/workspace/tor-leaf')
import dot6_images as d6
from dot6_images import *
from pal3 import w2rgb
S15=15
DOT=np.zeros((96,128),bool); DOT[46,63:65]=1; DOT[47:49,62:66]=1; DOT[49,63:65]=1
PAL={
 'home':'0EE8 0222 0000 0600 0622 0844 088C 066A 0AAA 0CCC 0EEE 0600 0622 0200 048C 0A84',
 'away':'0EE8 0222 0000 0600 0622 0844 088C 066A 0200 0600 0622 0CCC 0EEE 0AAA 048C 0A84',
 'alt1':'0EE8 0222 0000 0000 0200 0400 088C 066A 0200 0400 0400 08AA 0ACE 0688 048C 0A84',
 'alt2':'0EE8 0222 0000 0000 0040 0260 088C 066A 0240 0260 0260 0CCC 0EEE 0888 048C 0A84',
}
PN={'home':'HOME (TOR home)','away':'AWAY (TOR away)','alt1':'ALT1 Hometown Remix','alt2':'ALT2 St. Pats','rink':'RINK palette (line 0)'}
# role -> slot
ROLE={
 'home':dict(ice=0,halo=2,fill=3,veins=13,letters=10,g=9,p=8,L=6,D=7,dot=15),
 'away':dict(ice=0,halo=2,fill=3,veins=8,letters=12,g=11,p=13,L=6,D=7,dot=15),
 'alt1':dict(ice=0,halo=2,fill=5,veins=4,letters=12,g=11,p=11,L=6,D=7,dot=15),
 'alt2':dict(ice=0,halo=2,fill=5,veins=4,letters=12,g=11,p=13,L=6,D=7,dot=15),
 'rink':dict(ice=0x0EE8,halo=0x0C86,fill=0x0C86,veins=0x0EA8,letters=0x0EEE,g=0x0CCC,p=0x0AAC,L=0x088E,D=0x064C,dot=0x0C86),
}
def col(pk,role):
    v=ROLE[pk][role]
    if pk=='rink': return np.array(w2rgb(v),np.uint8)
    w=int(PAL[pk].split()[v],16); return np.array(w2rgb(w),np.uint8)
GIDX=leaf_idx(True)
CLS={'ice':[0],'letters':[1],'fill':[2],'halo':[3],'veins':[5,6]}
def render(pk,line='a1',dot=True):
    out=base.copy()
    leaf=np.zeros((96,128,3),np.uint8)
    for role,ks in CLS.items():
        for k in ks: leaf[GIDX==k]=col(pk,role)
    leaf[RING&M]=base[RING&M]
    out[M]=leaf[M]
    if line=='a1':
        ld=line_rgb({n:tuple(int(v) for v in col(pk,n)) for n in 'gpLD'})
        for (y,x),c in ld.items(): out[y,x]=c
    if dot: out[DOT]=col(pk,'dot')
    return out
SC=7; BOX=(29,16,99,80)
def nat(o,box=BOX,sc=SC):
    im=Image.fromarray(o).resize((128*sc,96*sc),Image.NEAREST); im=grid_overlay(im,sc,G,crest)
    return im.crop(tuple(v*sc for v in box))
def slotname(pk,role):
    v=ROLE[pk][role]
    if pk=='rink': return '$%04X'%v
    return '%d $%s'%(v,PAL[pk].split()[v])
def panel(pk,title_extra=''):
    im=nat(render(pk))
    pan=Image.new('RGB',(im.width,im.height+96),(248,249,252)); d=ImageDraw.Draw(pan)
    d.text((0,2),PN[pk]+title_extra,fill=(10,10,30),font=font(22))
    l1='fill %s, veins %s, letters %s'%(slotname(pk,'fill'),slotname(pk,'veins'),slotname(pk,'letters'))
    l2='halo %s, dot %s'%(slotname(pk,'halo'),slotname(pk,'dot'))
    l3='A1 line: edge %s/%s, red %s/%s'%(slotname(pk,'g'),slotname(pk,'p'),slotname(pk,'L'),slotname(pk,'D'))
    for i,t in enumerate((l1,l2,l3)): d.text((0,30+i*21),t,fill=(60,60,90),font=font(15,False))
    pan.paste(im,(0,96)); return pan
