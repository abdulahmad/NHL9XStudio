"""v2 sheets for a full-circle team (BOS, BUF): python3 sheets_v2.py <team>"""
import sys; T=sys.argv[1]; sys.path.insert(0,'/workspace/tor-leaf/'+T)
import importlib; A=importlib.import_module(T+'_run2'); B=importlib.import_module(T+'_build')
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import map_coordinates
CFG={'bos':dict(name='BOS',jerseys=('home','away','alt1'),default={'home':'rink','away':'rink','alt1':'rink'},grey='green TD mark',orange='GARDEN text (gold)',white_src=(45,52),
                lines=['text (d) + hue check 45; no tricks, all builds under 113','hollow line over a recovered full logo (gap rebuilt from the thefaceoff photo)']),
     'fla':dict(name='FLA',jerseys=('home','away','alt1'),default={'home':'team','away':'team','alt1':'team'},grey='ARENA lettering (navy)',orange='AMERANT BANK lettering (orange/red)',white_src=(80,82),
                lines=['text (d) + hue check 45; text force-mirror + 94% scale (ladder 1 and 3) to fit 113','hollow rows over a recovered logo; navy outline shows in the hollow (gap rebuilt from the thefaceoff photo)']),
     'nyr':dict(name='NYR',jerseys=('home','away','alt1','alt2','alt3'),default={j:'team' for j in ('home','away','alt1','alt2','alt3')},grey='',orange='',notext=True,white_src=(50,55),
                lines=['no arena text; text (d) n/a; no tricks needed (all builds under 113)','SOLID red line with white squares (stock pattern) drawn over the whole circle and logo (thefaceoff photo)']),
     'sj':dict(name='SJ',jerseys=('home','away','alt1','alt2'),default={'home':'team','away':'team','alt1':'rink','alt2':'team'},grey='SAP Center / at San Jose lettering (grey)',orange='SAP logos (blue)',white_src=(90,50),
                lines=['text (d) + hue 45; text force-mirror + 94% scale (ladder 1 + 3) to fit 113','patterned line outside, hollow rails inside; teal outline continues through the hollow']),
     'van':dict(name='VAN',jerseys=('home','away','alt1','alt2'),default={'home':'team','away':'team','alt1':'team','alt2':'team'},grey='',orange='ROGERS ARENA lettering (red)',white_src=(95,50),
                lines=['text (d) + hue 45; text force-mirror + 97% scale (ladder 1 + 3) to fit 113','patterned line ends before the circle (hollow dash at the edge); blue outline continues through the hollow']),
     'vgk':dict(name='VGK',jerseys=('home','away','alt1','alt2'),default={j:'team' for j in ('home','away','alt1','alt2')},grey='',orange='T-Mobile ARENA lettering (pink)',white_src=(102,58),
                lines=['text (d) + hue 45; 97% scale (ladder 3) to fit 113; text force-mirror gave no saving','patterned line to the circle edge, hollow rails inside; gold outline continues through the hollow']),
     'buf':dict(name='BUF',jerseys=('home','away','alt1','alt2'),default={'home':'team','away':'team','alt1':'team','alt2':'team'},grey='Key Bank Center lettering (grey)',orange='key icons (red)',white_src=(50,75),
                lines=['text (d) + hue check 45; away uses text force-mirror (114 -> 101, ladder step 1), others no tricks','hollow line over a recovered full logo (gap rebuilt from the thefaceoff photo)'])}[T]
NM=CFG['name']
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
f=lambda s,b=True: ImageFont.truetype(FB if b else FR,s)
BG=(248,249,252); INK=(10,10,30); SUB=(40,40,70); BLUE=(0,70,160)
def ct(d,x,y,t,fn,col=INK): w=d.textlength(t,font=fn); d.text((x-w/2,y),t,fill=col,font=fn)
def up(a,s): return Image.fromarray(np.asarray(a).astype(np.uint8)).resize((a.shape[1]*s,a.shape[0]*s),Image.NEAREST)
B.HUE_AA=45
R={}
for j in CFG['jerseys']:
    for lk in ('team','rink'): R[(j,lk)]=A.build('team',j,'d',lock=lk)
RK=A.build('rink','home','d')
_s=getattr(B,'SCALE',1.0); sx,sy=B.CL.axis_scales(96*_s,76*_s)
def source_view():
    p=B.sample_B(B.S.lrgb,B.S.la,sx,sy,1.0); pt=B.CL.sample_src(B.S.trgb,B.S.ta,sx,sy,1.0)
    ice=B.s2l(B.ICE)[None,None,:]; lin=p.A[...,None]*p.C+(1-p.A[...,None])*ice; lin=pt.A[...,None]*pt.C+(1-pt.A[...,None])*lin
    return np.round(B.l2s(lin)).astype(np.uint8)
SRCV=source_view()
def photo_view():
    CY,CX=np.mgrid[0:96,0:128]+0.5; Y=B.CL.SCY+(CY-48)/sy; X=B.CL.SCX+(CX-64)/sx; idx=[Y-.5,X-.5]
    return np.stack([map_coordinates(B.S.photo_reg[...,c],idx,order=1,mode='nearest') for c in range(3)],-1).clip(0,255).astype(np.uint8)
PHV=photo_view()
def n(k): return k['a']['unique']
def wcol(r):
    x=int(round(64+(CFG['white_src'][0]-B.CL.SCX)*sx)); y=int(round(48+(CFG['white_src'][1]-B.CL.SCY)*sy)); return tuple(int(v) for v in r['out'][y,x])
def sheet1(path):
    S=2; cw,ch=128*S,96*S; g=14; W=4*cw+5*g if False else 3*cw+4*g; H=60+ch+112
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,10,f'{NM} v2: source vs team mode vs rink mode',f(24))
    dj=CFG['jerseys'][0]; lk=CFG['default'][dj]; rt=R[(dj,lk)]
    P=[('Source + slivers',SRCV,'repo art + photo slivers'),(f'Team: {dj}, {lk}-lock',rt['out'],f"{n(rt)} tiles ({n(rt)-113:+d} vs 113)"),('Rink mode (rink-lock)',RK['out'],f"{n(RK)} tiles ({n(RK)-113:+d} vs 113)")]
    for i,(t,a,s) in enumerate(P):
        x=g+i*(cw+g); ct(d,x+cw/2,44,t,f(17)); im.paste(up(a,S),(x,70)); ct(d,x+cw/2,70+ch+6,s,f(16),BLUE)
    for k,l in enumerate(CFG['lines']+['logo, ring and text locked to ONE palette per build; AA circle; '+('solid line over ring and logo, squares = ice' if CFG.get('notext') else 'red rails over the ring, hollow rows show logo + ring')]): ct(d,W/2,70+ch+40+k*22,l,f(14,False),SUB)
    im.save(path); return im.size
def sheet2(path):
    S=3; cw,ch=128*S,96*S; g=14; W=2*cw+3*g; rowh=26+ch+24+16*5+16; H=64+len(CFG['jerseys'])*rowh+10
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,f'{NM} v2: every jersey, team-locked (left) vs rink-locked (right)',f(21))
    ct(d,W/2,38,'logo + ring + text all from ONE palette per panel; * = default pick; text (d) + hue 45',f(13,False),SUB)
    for ri,j in enumerate(CFG['jerseys']):
        for ci,lk in enumerate(('team','rink')):
            x=g+ci*(cw+g); y=60+ri*rowh; res=R[(j,lk)]; star='*' if CFG['default'][j]==lk else ''
            ct(d,x+cw/2,y,f"{star}{j.upper()} {lk}-locked  {n(res)} tiles ({n(res)-113:+d}), {len(res['conf'])} conflicts",f(15))
            im.paste(up(res['out'],S),(x,y+22))
            pal=B.cols(B.JER[j] if lk=='team' else B.RINKW)
            for k,col in enumerate(pal): d.rectangle([x+k*24,y+22+ch+4,x+k*24+22,y+22+ch+22],fill=col,outline=(0,0,0))
            lines=[f"logo+ring+text: {lk} palette; white fill = {wcol(res)}",f"ring colour {tuple(int(v) for v in B.nearest_slot(B.JER[j] if lk=='team' else B.RINKW,B.KEY['ring'])[2])}"]+([] if CFG.get('notext') else ([f"{CFG['grey']}: {tuple(int(v) for v in res['Tg'])}"] if CFG['grey'] else [])+[f"{CFG['orange']}: {tuple(int(v) for v in res['To'])}"])
            for k,t in enumerate(lines): d.text((x,y+22+ch+26+k*16),t,fill=SUB,font=f(12,False))
    im.save(path); return im.size
def sheet3(path):
    S=6; crops=[('Left edge: ring + line crossing',(8,36,36,24)),('Centre: dot + hollow rows',(46,40,36,16))]
    cw=36*S; ch=24*S; g=10; W=4*cw+5*g; H=60+len(crops)*(ch+50)+10
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,f'{NM} v2, 6x close-up: line, ring and logo',f(22))
    dj=CFG['jerseys'][0]; lk=CFG['default'][dj]
    cols_=[('Photo (thefaceoff)',PHV),('Source+recovered',SRCV),(f'Team {dj} {lk}-lock',R[(dj,lk)]['out']),('Rink',RK['out'])]
    for ri,(lab,(x0,y0,w,h)) in enumerate(crops):
        y=44+ri*(ch+50); ct(d,W/2,y,lab,f(16),SUB)
        for ci,(t,a) in enumerate(cols_):
            x=g+ci*(cw+g); im.paste(up(a[y0:y0+h,x0:x0+w],S),(x,y+24)); ct(d,x+cw/2,y+26+ch,t,f(14))
    im.save(path); return im.size
if __name__=='__main__':
    O=f'/workspace/tor-leaf/{T}/{T}_'
    print(sheet1(O+'source_team_rink_2x_v2.png'),sheet2(O+'jerseys_team_3x_v2.png'),sheet3(O+'line_logo_closeup_6x_v2.png'))
    print({f'{k[0]}_{k[1]}':(n(v),len(v['conf']),wcol(v)) for k,v in R.items()},'rink',n(RK),len(RK['conf']))
    Image.fromarray(np.dstack([B.S.lrgb,B.S.la*255]).astype(np.uint8),'RGBA').save(f'/workspace/tor-leaf/{T}/{NM}_big_recovered_logo.png')
