import sys; sys.path.insert(0,'/workspace/tor-leaf/det')
import pickle, numpy as np
from PIL import Image, ImageDraw, ImageFont
import det_build as B
R=pickle.load(open('det_results.pkl','rb'))
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
f=lambda s,b=True: ImageFont.truetype(FB if b else FR,s)
BG=(248,249,252); INK=(10,10,30); SUB=(40,40,70); OK=(0,70,160)
def ct(d,x,y,t,fn,col=INK): w=d.textlength(t,font=fn); d.text((x-w/2,y),t,fill=col,font=fn)
def source_view(sx,sy):
    pl=B.CL.sample_src(B.S.lrgb,B.S.la,sx,sy,1.0); pt=B.CL.sample_src(B.S.trgb,B.S.ta,sx,sy,1.0)
    ice=B.s2l(B.ICE)[None,None,:]
    lin=pl.A[...,None]*pl.C+(1-pl.A[...,None])*ice
    lin=pt.A[...,None]*pt.C+(1-pt.A[...,None])*lin
    return np.round(B.l2s(lin)).astype(np.uint8)
sx,sy=B.CL.axis_scales(96,76); rsx,rsy=B.CL.axis_scales(86,68)
SRC=source_view(sx,sy)
def sheet1(path):
    S=2; cw,ch=128*S,96*S; g=14; W=3*cw+4*g; H=60+ch+110
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,10,'DET: source vs team mode vs rink mode',f(24))
    P=[('Source (registered)',SRC,'repo big + big/text'),('Team mode (home)',R['team_home']['out'],f"{R['team_home']['a']['unique']} tiles (-{113-R['team_home']['a']['unique']} vs 113)"),
       ('Rink mode',R['rink']['out'],f"{R['rink']['a']['unique']} tiles (-{113-R['rink']['a']['unique']} vs 113)")]
    for i,(t,a,s) in enumerate(P):
        x=g+i*(cw+g); ct(d,x+cw/2,50,t,f(18)); im.paste(Image.fromarray(a).resize((cw,ch),Image.NEAREST),(x,76))
        ct(d,x+cw/2,76+ch+6,s,f(16),OK)
    ct(d,W/2,76+ch+40,'text option (d) in both; 0 palette conflicts; no text mirroring (DET text is asymmetric)',f(15,False),SUB)
    ct(d,W/2,76+ch+64,'ring: AA, open at the hollow rows; rink mode = true blue, team mode = team teal (divide)',f(15,False),SUB)
    im.save(path); return im.size
NOTES={'home':['logo: nearest slot (172,0,0) d.114 (step 1)',  'ring: rink $0C86 rejected by divide -> teal','text: grey slot 1, orange slot 14 (step 1)'],
       'away':['logo: slot (206,0,0) d.073 (step 1) - best red of the four','ring: rink $0C86 rejected by divide -> teal','text: grey slot 1, orange slot 14 (step 1)'],
       'alt1':['logo: slot (172,87,87) d.077 (step 1); only 4 logo slots used','ring: rink $0C86 rejected by divide -> teal','A1 line: no light grey -> pink (206,144,144), step 1'],
       'alt2':['logo: slot (172,87,87) d.077 (step 1); white slot used','ring: rink $0C86 rejected by divide -> teal','text: grey slot 1, orange slot 14 (step 1)']}
def sheet2(path):
    S=3; cw,ch=128*S,96*S; g=14; W=2*cw+3*g; rowh=60+ch+36+16*3+34
    H=56+2*rowh+10
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,10,'DET team mode, one row per jersey palette',f(24)); ct(d,W/2,38,'rows: home / away / alt1 / alt2 (alt2 = Hometown Remix); text (d); tile budget 113',f(15,False),SUB)
    for i,j in enumerate(('home','away','alt1','alt2')):
        r,c=divmod(i,2); x=g+c*(cw+g); y=60+r*rowh; res=R['team_'+j]
        ct(d,x+cw/2,y,f"{j.upper()}  {res['a']['unique']} tiles ({res['a']['unique']-113} vs 113), {len(res['conf'])} conflicts",f(17)); 
        im.paste(Image.fromarray(res['out']).resize((cw,ch),Image.NEAREST),(x,y+28))
        # palette swatches
        for k,col in enumerate(B.cols(B.JER[j])): d.rectangle([x+k*24,y+28+ch+4,x+k*24+22,y+28+ch+22],fill=col,outline=(0,0,0))
        for n,t in enumerate(NOTES[j]): d.text((x,y+28+ch+28+n*18),t,fill=SUB,font=f(13,False))
    im.save(path); return im.size
def crop_sheet(path):
    S=4; w,h=60,36; cw,ch=w*S,h*S; g=12; W=3*cw+4*g
    rows=[('Left edge: ring gap, A1 line, puck + orange text',(2,30)),('Logo: wing, wheel, HOCKEYTOWN',(34,16))]
    H=50+len(rows)*(ch+70)
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,10,'DET close-up (4x): source | team (home) | rink',f(22))
    for ri,(lab,(x0,y0)) in enumerate(rows):
        y=44+ri*(ch+70); ct(d,W/2,y,lab,f(17),SUB)
        for ci,(t,a) in enumerate((('Source',SRC),('Team (home)',R['team_home']['out']),('Rink',R['rink']['out']))):
            x=g+ci*(cw+g); im.paste(Image.fromarray(a[y0:y0+h,x0:x0+w]).resize((cw,ch),Image.NEAREST),(x,y+26)); ct(d,x+cw/2,y+28+ch,t,f(16))
    im.save(path); return im.size
if __name__=='__main__':
    print(sheet1('det_source_team_rink_2x.png'),sheet2('det_jerseys_team_3x.png'),crop_sheet('det_closeup_4x.png'))
