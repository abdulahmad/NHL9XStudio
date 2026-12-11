import sys; sys.path.insert(0,'/workspace/tor-leaf/bos')
import bos_run2 as A, bos_build as B, numpy as np
from PIL import Image, ImageDraw, ImageFont
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
f=lambda s,b=True: ImageFont.truetype(FB if b else FR,s)
BG=(248,249,252); INK=(10,10,30); SUB=(40,40,70); BLUE=(0,70,160)
def ct(d,x,y,t,fn,col=INK): w=d.textlength(t,font=fn); d.text((x-w/2,y),t,fill=col,font=fn)
def up(a,s): return Image.fromarray(np.asarray(a).astype(np.uint8)).resize((a.shape[1]*s,a.shape[0]*s),Image.NEAREST)
B.HUE_AA=45
R={('team',j):A.build('team',j,'d') for j in B.JER}; R[('rink','home')]=A.build('rink','home','d')
def source_view(sx,sy):
    p=B.sample_B(B.S.lrgb,B.S.la,sx,sy,1.0); pt=B.CL.sample_src(B.S.trgb,B.S.ta,sx,sy,1.0)
    ice=B.s2l(B.ICE)[None,None,:]
    lin=p.A[...,None]*p.C+(1-p.A[...,None])*ice; lin=pt.A[...,None]*pt.C+(1-pt.A[...,None])*lin
    return np.round(B.l2s(lin)).astype(np.uint8)
sx,sy=B.CL.axis_scales(96,76); SRCV=source_view(sx,sy)
def n_of(k): return R[k]['a']['unique']
def sheet1(path):
    S=2; cw,ch=128*S,96*S; g=14; W=3*cw+4*g; H=60+ch+100
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,10,'BOS: source vs team mode vs rink mode',f(24))
    P=[('Source (registered)',SRCV,'repo big + big/text'),('Team mode (home)',R[('team','home')]['out'],f"{n_of(('team','home'))} tiles ({n_of(('team','home'))-113:+d} vs 113)"),('Rink mode',R[('rink','home')]['out'],f"{n_of(('rink','home'))} tiles ({n_of(('rink','home'))-113:+d} vs 113)")]
    for i,(t,a,s) in enumerate(P):
        x=g+i*(cw+g); ct(d,x+cw/2,44,t,f(18)); im.paste(up(a,S),(x,70)); ct(d,x+cw/2,70+ch+6,s,f(16),BLUE)
    ct(d,W/2,70+ch+40,'text (d) + hue check 45; logo ring redrawn as an anti-aliased circle (no separate outline); red line over ring and logo',f(14,False),SUB)
    ct(d,W/2,70+ch+62,'hollow-line gap in the source is remapped (Variant B) onto rows 45-50; no tricks, all builds under 113',f(14,False),SUB)
    im.save(path); return im.size
def notes(r):
    dec=r['dec']; n=[]
    for e,lab in (('logo','logo'),('ring','ring (logo outline)'),('grey','green TD mark'),('orange','orange GARDEN text')):
        n.append(f"{lab}: {dec[e][0]} palette, step {dec[e][1]}")
    return n
def sheet2(path):
    S=3; cw,ch=128*S,96*S; g=14; W=2*cw+3*g; rowh=30+ch+30+16*5+14; H=60+2*rowh+10
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'BOS team mode, one panel per jersey palette',f(24))
    ct(d,W/2,36,'home / away / alt1 (Hometown Remix); text (d) + hue check 45; budget 113',f(14,False),SUB)
    for i,j in enumerate(('home','away','alt1')):
        r,c=divmod(i,2); x=g+c*(cw+g); y=58+r*rowh; res=R[('team',j)]; n=res['a']['unique']
        ct(d,x+cw/2,y,f"{j.upper()}  {n} tiles ({n-113:+d} vs 113), {len(res['conf'])} conflicts",f(17))
        im.paste(up(res['out'],S),(x,y+26))
        for k,col in enumerate(B.cols(B.JER[j])): d.rectangle([x+k*24,y+26+ch+4,x+k*24+22,y+26+ch+22],fill=col,outline=(0,0,0))
        for k,t in enumerate(notes(res)): d.text((x,y+26+ch+28+k*16),t,fill=SUB,font=f(13,False))
        d.text((x,y+26+ch+28+4*16),f"TD mark {tuple(int(v) for v in res['Tg'])}; GARDEN {tuple(int(v) for v in res['To'])}",fill=SUB,font=f(12,False))
    im.save(path); return im.size
def sheet3(path):
    S=6; crops=[('Left edge: ring + line crossing',(8,36,36,24)),('Centre: dot + hollow gap',(46,40,36,16))]
    cw=36*S; ch=24*S; g=10; W=4*cw+5*g; H=60+len(crops)*(ch+50)+10
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'BOS 6x close-up: line, ring and logo',f(22))
    cols_=[('Source',SRCV),('Team home',R[('team','home')]['out']),('Team alt1',R[('team','alt1')]['out']),('Rink',R[('rink','home')]['out'])]
    for ri,(lab,(x0,y0,w,h)) in enumerate(crops):
        y=44+ri*(ch+50); ct(d,W/2,y,lab,f(16),SUB)
        for ci,(t,a) in enumerate(cols_):
            x=g+ci*(cw+g); im.paste(up(a[y0:y0+h,x0:x0+w],S),(x,y+24)); ct(d,x+cw/2,y+26+ch,t,f(14))
    im.save(path); return im.size
if __name__=='__main__':
    print(sheet1('bos_source_team_rink_2x.png'),sheet2('bos_jerseys_team_3x.png'),sheet3('bos_line_logo_closeup_6x.png'))
    print({f'{k[0]}_{k[1]}':(v['a']['unique'],len(v['conf'])) for k,v in R.items()})
