# v5: real TOR home palette (Dec 8 roster), unmodified. Lettering = slot 10 $0EEE.
import opt3
from opt3 import *
REAL_TXT='0EE8 0222 0000 0600 0622 0844 088C 066A 0AAA 0CCC 0EEE 0600 0622 0200 048C 0A84'
HOME5=[int(t,16) for t in REAL_TXT.split()]
HR5=[w2rgb(w) for w in HOME5]
LET=10
VEIN5={0:0,1:LET,2:3,3:2,5:13,6:13}   # letters slot 10, halo slot 2, fill slot 3, veins slot 13
def leaf_rgb5(veined=True):
    g=leaf_idx(veined);out=np.zeros(g.shape+(3,),np.uint8)
    for k,s in VEIN5.items(): out[g==k]=HR5[s]
    out[RING&M]=base[RING&M];return out,g
# red-line pattern cells -> slots (nearest line-2 colour, see notes)
A1=dict(g=9,p=8,L=6,D=7); B1=dict(g=9,p=9,L=6,D=6); B2=dict(g=9,p=9,L=7,D=7); DD=None
OPT5={'a1':A1,'b1':B1,'b2':B2,'d':DD}
def compose5(key):
    lr,g=leaf_rgb5(True);out=base.copy();out[M]=lr[M]
    sp=OPT5[key];ld={}
    if sp is not None:
        ld=line_rgb({n:HR5[s] for n,s in sp.items()})
        for (y,x),c in ld.items(): out[y,x]=c
    return out
T={'a1':'A1 dither (line slots 9/8/6/7)','b1':'B1 solid pink-red (slot 6, $088C)','b2':'B2 solid dusty red (slot 7, $066A)','d':'D transparent (no line)'}
SLOTS={'a1':'slots 0,2,3,13 + letters 10 + line 9,8,6,7','b1':'slots 0,2,3,13 + letters 10 + line 9,6','b2':'slots 0,2,3,13 + letters 10 + line 9,7','d':'slots 0,2,3,13 + letters 10'}
def native4(out,sc=7):
    im=Image.fromarray(out).resize((128*sc,96*sc),Image.NEAREST);im=grid_overlay(im,sc,G,crest);return im.crop((16*sc,16*sc,112*sc,80*sc))
ims=[];info={}
for k in ['a1','b1','b2','d']:
    out=compose5(k);im=native4(out)
    pan=Image.new('RGB',(im.width,im.height+60),(248,249,252));d=ImageDraw.Draw(pan)
    d.text((0,2),T[k],fill=(10,10,30),font=font(22));d.text((0,32),'palette: '+SLOTS[k],fill=(60,60,90),font=font(16,False));pan.paste(im,(0,60));ims.append(pan)
    cu=colours_used(out);info[k]=dict(ncol=len(cu),cols=['#%02X%02X%02X'%c for c in cu],white_px=int((out[M]==(255,255,255)).all(1).sum()))
    Image.fromarray(out).save('v5_%s_veined_128x96.png'%k)
H=sum(p.height for p in ims)+10*3
sh=Image.new('RGB',(ims[0].width,H),(248,249,252));y=0
for p in ims: sh.paste(p,(0,y));y+=p.height+10
labelled(sh,'VEINED leaf, WHITE lettering ($0EEE = slot 10): A1 / B1 / B2 / D',['Native 7x, 8x8 grid. Magenta = 52 logo tiles, orange = crest slot. Line over the leaf, no cutout.','Real palette, unmodified. Lettering white = slot 10 $0EEE. Veins = slot 13, fill = slot 3, halo = slot 2.'],minw=900,pixel=True).save('v5_sheet_native7x_veined_white_A1_B1_B2_D.png')
def rink3(key):
    out=compose5(key);im=Image.fromarray(out).resize((384,288),Image.NEAREST);im=grid_overlay(im,3,G,crest)
    pan=Image.new('RGB',(im.width,im.height+26),(248,249,252));d=ImageDraw.Draw(pan);d.text((0,2),T[key],fill=(10,10,30),font=font(15));pan.paste(im,(0,26));return pan
def pair(k1,k2,title,fn):
    p1,p2=rink3(k1),rink3(k2);s=Image.new('RGB',(p1.width*2+10,p1.height),(248,249,252));s.paste(p1,(0,0));s.paste(p2,(p1.width+10,0))
    labelled(s,title,['Veined leaf, white lettering (slot 10, $0EEE). 3x, 8x8 grid, magenta tiles, orange crest slot.'],minw=800,pixel=True).save(fn)
pair('a1','b1','ON RINK 3x: A1 (left) and B1 (right)','v5_rink3x_A1_B1.png')
pair('b2','d','ON RINK 3x: B2 (left) and D (right)','v5_rink3x_B2_D.png')
# palette sheet
W=1000;cw=W//8;im=Image.new('RGB',(W,2*150+70),(248,249,252));d=ImageDraw.Draw(im)
d.text((8,6),'Line 2 = real TOR home (Dec 8 roster), unmodified',fill=(10,10,30),font=font(20))
roles={0:'ice',1:'-',2:'black halo',3:'FILL navy',4:'-',5:'-',6:'red B1 / A1',7:'red B2 / A1',8:'A1 edge shade',9:'line grey edge',10:'WHITE LETTERS',11:'-',12:'-',13:'VEINS/halo navy',14:'-',15:'-'}
for i,(w,c) in enumerate(zip(HOME5,HR5)):
    x=(i%8)*cw;y=34+(i//8)*158
    d.rectangle([x+4,y,x+cw-4,y+70],fill=c,outline=(0,0,0),width=3 if i in (8,9,10) else 1)
    d.text((x+8,y+76),'slot %d $%04X'%(i,w),fill=(0,0,0),font=font(14));d.text((x+8,y+96),'#%02X%02X%02X'%c,fill=(0,0,0),font=font(14,False));d.text((x+8,y+116),roles[i],fill=(120,40,0) if i==10 else (40,40,110),font=font(13))
im.save('v5_palette_line2_white.png')
json.dump(info,open('v5_checks.json','w'),indent=1);print(json.dumps(info,indent=1))
for f in ['v5_sheet_native7x_veined_white_A1_B1_B2_D.png','v5_rink3x_A1_B1.png','v5_rink3x_B2_D.png','v5_palette_line2_white.png']: print(f,Image.open(f).size)
