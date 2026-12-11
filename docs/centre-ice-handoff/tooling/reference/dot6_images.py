import opt5_images as o5
from opt5_images import *
DOT=np.zeros((96,128),bool); DOT[46,63:65]=1; DOT[47:49,62:66]=1; DOT[49,63:65]=1
CORE=np.zeros_like(DOT); CORE[47:49,63:65]=1
RINGD=DOT&~CORE
OUT=ndi.binary_dilation(DOT,structure=np.ones((3,3)))&~DOT
def S(i): return np.array(HR5[i],np.uint8)
# name -> list of (mask, slot)
DOPTS={
 'dot1':('Dot1 solid slot 5 ($0844)',[(DOT,5)]),
 'dot2':('Dot2 slot 3 ($0600) centre, slot 4 ($0622) ring',[(RINGD,4),(CORE,3)]),
 'dot3':('Dot3 slot 4 ($0622) centre, slot 5 ($0844) ring',[(RINGD,5),(CORE,4)]),
 'dot4':('Dot4 slot 5 ($0844) dot + 1px slot 2 (black) outline',[(OUT,2),(DOT,5)]),
}
def render(line,dot):
    out=compose5(line)
    for m,s in DOPTS[dot][1]: out[m]=S(s)
    return out
def panel(line,dot,sc,crop=None):
    out=render(line,dot); im=Image.fromarray(out).resize((128*sc,96*sc),Image.NEAREST); im=grid_overlay(im,sc,G,crest)
    if crop: im=im.crop(tuple(v*sc for v in crop))
    return im
KEYS=['dot1','dot2','dot3','dot4']; LINES=['d','a1']
# native 7x sheet, cropped to centre area x 16..112, y 24..72
panels={}
for k in KEYS:
  for l in LINES:
    im=panel(l,k,7,(16,24,112,72))
    pan=Image.new('RGB',(im.width,im.height+58),(248,249,252)); d=ImageDraw.Draw(pan)
    d.text((0,2),DOPTS[k][0],fill=(10,10,30),font=font(19))
    d.text((0,30),'on option '+('D (no line)' if l=='d' else 'A1 (line slots 9/8/6/7)'),fill=(60,60,90),font=font(18,False))
    pan.paste(im,(0,58)); panels[(k,l)]=pan
pw,ph=panels[('dot1','d')].size
from PIL import ImageFont
for (k,l),pan in panels.items():
  bb=ImageDraw.Draw(pan).textbbox((0,2),DOPTS[k][0],font=font(19)); print(k,l,'label right edge',bb[2],'panel width',pan.width)
sh=Image.new('RGB',(pw*2+10,ph*4+30),(248,249,252))
for r,k in enumerate(KEYS):
  for c,l in enumerate(LINES): sh.paste(panels[(k,l)],(c*(pw+10),r*(ph+10)))
labelled(sh,'Centre faceoff DOT options on the veined leaf: D (left) / A1 (right)',['Native 7x, 8x8 grid, cropped to centre. Magenta = logo tiles. Stock dot shape/position: x 62-65, y 46-49.','Stock dot #3451CD; nearest line-2 = slot 5 $0844 (87,87,144), dist 70.6. Lettering = slot 10.'],minw=900,pixel=False).save('v6_dot_sheet_native7x.png')
# rink 3x full
def rink_panel(l,k):
    im=panel(l,k,3)
    pan=Image.new('RGB',(im.width,im.height+50),(248,249,252)); d=ImageDraw.Draw(pan)
    short={'dot1':'Dot1 solid slot 5 ($0844)','dot2':'Dot2 slot 3 centre / slot 4 ring','dot3':'Dot3 slot 4 centre / slot 5 ring','dot4':'Dot4 slot 5 + black slot 2 outline'}[k]
    d.text((0,2),short,fill=(10,10,30),font=font(18))
    d.text((0,26),'on option '+('D (no line)' if l=='d' else 'A1'),fill=(60,60,90),font=font(15,False))
    pan.paste(im,(0,50)); return pan
for grp,ks in (('1_2',['dot1','dot2']),('3_4',['dot3','dot4'])):
    ps=[rink_panel(l,k) for k in ks for l in LINES]
    w,h=ps[0].size
    s=Image.new('RGB',(w*2+10,h*2+10),(248,249,252))
    for i,p in enumerate(ps): s.paste(p,((i%2)*(w+10),(i//2)*(h+10)))
    labelled(s,'ON RINK 3x: %s and %s (D left, A1 right)'%(ks[0].replace('dot','Dot'),ks[1].replace('dot','Dot')),['Veined leaf, white lettering (slot 10 $0EEE). 3x, 8x8 grid, magenta tiles, orange crest slot.'],minw=800,pixel=False).save('v6_dot_rink3x_%s.png'%grp)
for f in ['v6_dot_sheet_native7x.png','v6_dot_rink3x_1_2.png','v6_dot_rink3x_3_4.png']: print(f,Image.open(f).size)
