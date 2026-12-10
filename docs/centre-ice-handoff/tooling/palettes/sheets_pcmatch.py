"""sheets for the PC-matched Genesis jersey palettes: palettes/pc_matched_palette_sheet.png and palettes/tl_compare_<team>.png"""
import sys,csv,pickle,json,base64
sys.argv=['x']; sys.path.insert(0,'/workspace/tor-leaf/palettes')
import numpy as np, derive_pc_matched as d
from PIL import Image,ImageDraw,ImageFont
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
f=lambda s,b=True: ImageFont.truetype(FB if b else FR,s)
BG=(248,249,252); INK=(10,10,30); SUB=(40,40,70)
old={(r[0],r[1]):r[2].split() for r in csv.reader(open(d.D+'colours.csv'))}
new={(r[0],r[1]):r[2].split() for r in csv.reader(open('/workspace/tor-leaf/palettes/colours_pc_matched.csv'))}
fr=json.load(open('/workspace/wt-review/Sprite-Tagger/frames/94g.frames.json'))['frames']['707']
SP=np.frombuffer(base64.b64decode(fr['b64']),np.uint8).reshape(fr['h'],fr['w'])
ICEC=(226,231,238)
def rgb(w): return tuple(int(v) for v in d.unword(w))
def sprite(pal,sc=2):
    im=np.zeros(SP.shape+(3,),np.uint8); im[:]=ICEC
    for v in np.unique(SP):
        if v>=32 and v<48: im[SP==v]=rgb(pal[v-32])
    return Image.fromarray(im).resize((SP.shape[1]*sc,SP.shape[0]*sc),Image.NEAREST)
SL=(3,4,5,8,9,10,11,12,13)
def sw(dr,x,y,pal,s=15):
    for k,i in enumerate(SL): dr.rectangle([x+k*(s+3),y,x+k*(s+3)+s,y+s],fill=rgb(pal[i]),outline=(0,0,0))
def ct(dr,x,y,t,fn,col=INK): w=dr.textlength(t,font=fn); dr.text((x-w/2,y),t,fill=col,font=fn)
TEAMS=('BOS','NYR','SJS','VAN','VGK','DET'); NM={'SJS':'SJ'}
rows=[(t,j) for t in TEAMS for j in ('home','away','alt1','alt2','alt3') if (t,j) in old and (t,j) in d.pc]
rh=116; W=1000; H=70+len(rows)*rh
im=Image.new('RGB',(W,H),BG); dr=ImageDraw.Draw(im)
ct(dr,W/2,8,'Genesis fallback jersey palettes: old (Studio colours.csv) vs PC-matched',f(22))
ct(dr,W/2,40,'swatches = slots 3 4 5 (pants) | 8 9 (stripe ramp B) | 10 (colour C) | 11 12 13 (jersey med/light/dark); sprite = 94G frame 707',f(12,False),SUB)
for ri,(t,j) in enumerate(rows):
    y=62+ri*rh; dr.text((8,y+4),f'{NM.get(t,t)} {j}',fill=INK,font=f(16))
    pcc=d.pc[(t,j)]; ref=[pcc[d.Z[z]] for z in ('jersey light','jersey medium','jersey dark','pants medium','arm stripe 1 medium','arm stripe 2 medium','arm stripe 3 medium','waist 2 medium','socks stripe 2 medium')]
    dr.text((8,y+30),'PC zones:',fill=SUB,font=f(11,False))
    for k,c in enumerate(ref): dr.rectangle([8+k*20,y+46,8+k*20+16,y+62],fill=tuple(c),outline=(0,0,0))
    dr.text((8,y+66),'jL jM jD pants a1 a2 a3 w2 s2',fill=SUB,font=f(10,False))
    for ci,(lab,pal,x0) in enumerate((('OLD',old[(t,j)],220),('NEW (PC-matched)',new[(t,j)],620))):
        dr.text((x0,y),lab,fill=BLUE if False else INK,font=f(13))
        im.paste(sprite(pal),(x0,y+18)); sw(dr,x0+60,y+30,pal)
        dr.text((x0+60,y+52),' '.join(pal[i] for i in SL[:5]),fill=SUB,font=f(10,False)); dr.text((x0+60,y+66),' '.join(pal[i] for i in SL[5:]),fill=SUB,font=f(10,False))
    dr.line([8,y+rh-6,W-8,y+rh-6],fill=(210,212,222))
im.save('/workspace/tor-leaf/palettes/pc_matched_palette_sheet.png'); print(im.size)
# per-team team-lock comparison
for T in ('bos','nyr','sj','van','vgk','det'):
    O=pickle.load(open(f'/workspace/tor-leaf/palettes/tl/{T}_old.pkl','rb')); N=pickle.load(open(f'/workspace/tor-leaf/palettes/tl/{T}_new.pkl','rb'))
    js=[j for j in O if 'img' in O[j]]; S=3; cw=128*S; g=14; Wd=2*cw+3*g; rh2=22+96*S+40
    im=Image.new('RGB',(Wd,70+len(js)*rh2),BG); dr=ImageDraw.Draw(im)
    ct(dr,Wd/2,8,f'{T.upper()} team-lock: old Genesis palette (left) vs PC-matched (right)',f(20)); ct(dr,Wd/2,38,'same v2 pipeline (text d + hue 45); budget 113 tiles',f(12,False),SUB)
    for ri,j in enumerate(js):
        y=60+ri*rh2
        for ci,(lab,R) in enumerate((('old',O),('new',N))):
            x=g+ci*(cw+g); r=R[j]; extra=''
            ct(dr,x+cw/2,y,f"{j.upper()} {lab}: {r['tiles']} tiles ({r['tiles']-113:+d}), {r['conf']} conflicts",f(14))
            im.paste(Image.fromarray(np.asarray(r['img']).astype(np.uint8)).resize((cw,96*S),Image.NEAREST),(x,y+20))
            for k,c in enumerate(r['pal']): dr.rectangle([x+k*22,y+20+96*S+6,x+k*22+19,y+20+96*S+24],fill=tuple(int(v) for v in c),outline=(0,0,0))
    im.save(f'/workspace/tor-leaf/palettes/tl_compare_{T}.png'); print(T,im.size)
