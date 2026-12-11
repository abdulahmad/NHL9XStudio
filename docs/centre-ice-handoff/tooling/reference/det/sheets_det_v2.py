import sys; sys.path.insert(0,'/workspace/tor-leaf/det')
import det_run2 as A, det_build as B, det_text as T, det_white as DW, numpy as np
from PIL import Image, ImageDraw, ImageFont
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
f=lambda s,b=True: ImageFont.truetype(FB if b else FR,s)
BG=(248,249,252); INK=(10,10,30); SUB=(40,40,70); BLUE=(0,70,160); OVER=(150,60,0)
def ct(d,x,y,t,fn,col=INK): w=d.textlength(t,font=fn); d.text((x-w/2,y),t,fill=col,font=fn)
T.SHARP['s1']=dict(thr=0.5); T.SHARP['s2']=dict(thr=0.35)
DEF_HUE=45
def build(mode,j,tm='d',hue=DEF_HUE,white=None):
    B.HUE_AA=hue; B.WHITE_MODE=white
    return A.build(mode,j,tm)
def up(a,s): return Image.fromarray(np.asarray(a).astype(np.uint8)).resize((a.shape[1]*s,a.shape[0]*s),Image.NEAREST)

def text_sheet(path):
    opts=[('(b) in-palette AA','b',0),('(d) supersampled','d',0),('(d) + hue check 45','d',45),('(d) + hue check 25','d',25),
          ('s1 sharp, no AA','s1',0),('s2 sharp, no AA','s2',0),('(e) bolder','e',0)]
    S=4; x0,y0,w,h=68,64,60,32; cw,ch=w*S,h*S; g=8
    ncol=4
    W=ncol*(cw+g)+g
    rowh=52+ch+46
    H=60+4*rowh+40
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'DET v2: "Little Caesars" text options, 4x close-up',f(24))
    ct(d,W/2,36,'bottom-right arc; tile counts are for the whole 128x96 build (budget 113)',f(14,False),SUB)
    cells=[(m,o) for m in ('team','rink') for o in opts]+[]
    cells=cells[:7]+[None]+cells[7:]
    for k,cell in enumerate(cells):
        if cell is None: continue
        mode,(lab,tm,hue)=cell
        ri,ci=divmod(k,ncol)
        y=62+ri*rowh
        if True:
            r=build(mode,'home',tm,hue); o=r['out']; n=r['a']['unique']
            x=g+ci*(cw+g)
            ct(d,x+cw/2,y,'TEAM home' if mode=='team' else 'RINK',f(13),SUB)
            ct(d,x+cw/2,y+16,lab,f(14))
            im.paste(up(o[y0:y0+h,x0:x0+w],S),(x,y+38))
            over=n>113
            ct(d,x+cw/2,y+40+ch,f"{n} tiles ({n-113:+d} vs 113)"+(' OVER' if over else ''),f(14),OVER if over else BLUE)
    ct(d,W/2,H-30,'hue check: orange-text edge shades must be within 45 / 25 deg of the orange hue, so grey fringes go away',f(13,False),SUB)
    im.save(path); return im.size

def alt1_sheet(path):
    S=4; x0,y0,w,h=46,8,38,80; cw,ch=w*S,h*S; g=14; labw=330
    W=labw+cw+2*g; rowh=ch+g
    H=78+3*rowh+10
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'DET v2: Alt1 logo white options, 4x',f(26))
    ct(d,W/2,44,'Alt1 team palette has no white or grey (slots 8-13 are reds)',f(16,False),SUB)
    rc=build('team','alt1',white=None); wb=DW.white_borrow(rc,'alt1')
    cc=build('team','alt1',white='cream')
    P=[('(iii) Current',rc['out'],rc['a']['unique'],['white fell to ice:','247 source-white px are ice']),
       ('(i) Cream',cc['out'],cc['a']['unique'],['team slot 6 $088C:','those 247 px become','(206,144,144)']),
       ('(ii) Rink-white borrow',wb['out'],rc['a']['unique'],['rejected by divide check:',f"{wb['blocked']}/{wb['total']} white-logo tiles share",'team-only art'])]
    for i,(t,o,n,notes) in enumerate(P):
        y=78+i*rowh; x=labw+g
        im.paste(up(o[y0:y0+h,x0:x0+w],S),(x,y))
        ly=y+ch/2-60
        ct(d,labw/2+g/2,ly,t,f(22))
        ct(d,labw/2+g/2,ly+32,f"{n} tiles ({n-113:+d} vs 113)",f(18),BLUE)
        for k,t2 in enumerate(notes): ct(d,labw/2+g/2,ly+60+k*20,t2,f(15,False),OVER if 'rejected' in t2 else SUB)
    im.save(path); return im.size,wb

def jersey_sheet(path):
    S=3; cw,ch=128*S,96*S; g=14; W=2*cw+3*g; rowh=30+ch+30+16*4+14
    H=60+2*rowh+10
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'DET v2 team mode, one panel per jersey palette',f(24))
    ct(d,W/2,36,'text (d) + hue check 45; AA ring; in-game patterned line (24 px) continued, ice in hollow; red line over circle; budget 113',f(13,False),SUB)
    res={}
    for i,j in enumerate(('home','away','alt1','alt2')):
        r,c=divmod(i,2); x=g+c*(cw+g); y=58+r*rowh; b=build('team',j); res[j]=b; n=b['a']['unique']
        ct(d,x+cw/2,y,f"{j.upper()}  {n} tiles ({n-113:+d} vs 113), {len(b['conf'])} conflicts",f(17))
        im.paste(up(b['out'],S),(x,y+26))
        for k,col in enumerate(B.cols(B.JER[j])): d.rectangle([x+k*24,y+26+ch+4,x+k*24+22,y+26+ch+22],fill=col,outline=(0,0,0))
        dec=b['dec']
        notes=[f"logo: {dec['logo'][0]} palette (step {dec['logo'][1]})", f"ring: {dec['ring'][0]} palette" + (f"; rink-blue tiles {b['ring_tiles']['total']-b['ring_tiles']['team_left']}, team-teal tiles {b['ring_tiles']['team_left']}" if b.get('ring_tiles') else ''),
               f"grey text: {dec['grey'][0]} palette {tuple(int(v) for v in b['Tg'])}", f"orange text: {dec['orange'][0]} palette {tuple(int(v) for v in b['To'])}"]
        for k,t in enumerate(notes): d.text((x,y+26+ch+28+k*16),t,fill=SUB,font=f(13,False))
    im.save(path); return im.size,res
if __name__=='__main__':
    print(text_sheet('det_text_options_closeup_4x_v2.png'))
    print(alt1_sheet('det_alt1_white_options_3x_v2.png')[0])
    s,res=jersey_sheet('det_jerseys_team_3x_v2.png'); print(s)
