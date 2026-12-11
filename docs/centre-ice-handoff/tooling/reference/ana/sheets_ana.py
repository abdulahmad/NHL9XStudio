import sys; sys.path.insert(0,'/workspace/tor-leaf/ana')
import pickle, numpy as np
from PIL import Image, ImageDraw, ImageFont
import ana_build as B
R=pickle.load(open('ana_results.pkl','rb')); T=pickle.load(open('ana_tight.pkl','rb'))
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
f=lambda s,b=True: ImageFont.truetype(FB if b else FR,s)
BG=(248,249,252); INK=(10,10,30); SUB=(40,40,70); OK=(0,70,160); OVER=(190,95,0)
def ct(d,x,y,t,fn,col=INK): w=d.textlength(t,font=fn); d.text((x-w/2,y),t,fill=col,font=fn)
def source_view(sx,sy):
    pl=B.CL.sample_src(B.S.lrgb,B.S.la,sx,sy,1.0); pt=B.CL.sample_src(B.S.trgb,B.S.ta,sx,sy,1.0)
    ice=B.s2l(B.ICE)[None,None,:]
    lin=pl.A[...,None]*pl.C+(1-pl.A[...,None])*ice
    lin=pt.A[...,None]*pt.C+(1-pt.A[...,None])*lin
    return np.round(B.l2s(lin)).astype(np.uint8)
SRC=source_view(*B.CL.axis_scales(96,76))
def tcount(n): d=n-113; return f"{n} tiles ({'+' if d>0 else ''}{d} vs 113)"
def sheet1(path):
    S=2; cw,ch=128*S,96*S; g=14; W=3*cw+4*g; H=48+ch+90
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'ANA: source vs team mode vs rink mode',f(24))
    P=[('Source (registered)',SRC,'repo big + big/text'),('Team mode (home)',R['team_home']['out'],tcount(R['team_home']['a']['unique'])),('Rink mode',R['rink_home']['out'],tcount(R['rink_home']['a']['unique']))]
    for i,(t,a,s) in enumerate(P):
        x=g+i*(cw+g); ct(d,x+cw/2,42,t,f(18)); im.paste(Image.fromarray(a).resize((cw,ch),Image.NEAREST),(x,68))
        ct(d,x+cw/2,68+ch+6,s,f(16),OK)
    ct(d,W/2,68+ch+36,'text option (d); 0 palette conflicts; text is rot180-symmetric, so element force-mirroring (180 deg) is on',f(15,False),SUB)
    ct(d,W/2,68+ch+58,'source has no art across the line, so the standard hollow A1 line is used (no Variant B)',f(15,False),SUB)
    im.save(path); return im.size
def sheet2(path):
    S=3; cw,ch=128*S,96*S; g=14
    js=[('home','team_home'),('away','team_away'),('alt1 (Hometown Remix)','team_alt1')]
    W=2*cw+3*g; rowh=30+ch+28+3*17+22; H=56+2*rowh
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'ANA team mode, one panel per jersey palette',f(24)); ct(d,W/2,36,'home / away / alt1 (no alt2 in colours.csv); text (d); budget 113',f(15,False),SUB)
    for i,(lab,k) in enumerate(js):
        r_,c_=divmod(i,2); x=g+c_*(cw+g); y=58+r_*rowh; res=R[k]
        ct(d,x+cw/2,y,f"{lab.upper()}  {tcount(res['a']['unique'])}, {len(res['conf'])} conflicts",f(17))
        im.paste(Image.fromarray(res['out']).resize((cw,ch),Image.NEAREST),(x,y+26))
        for n_,col in enumerate(B.cols(B.JER[k.split('_')[1]])): d.rectangle([x+n_*24,y+26+ch+4,x+n_*24+22,y+26+ch+22],fill=col,outline=(0,0,0))
        dec=res['dec']
        for n_,e in enumerate(('logo','ring','grey','orange')):
            p,step,note=dec[e]; nm={'grey':'grey text','orange':'red text'}.get(e,e)
            if 'rejected' in note:
                txt=f"{nm}: rink rejected by divide -> team teal"
            else:
                import re
                sl=re.search(r'slot (\d+) \(([^)]*)\)',note); txt=f"{nm}: {p} palette, step {step}" + (f", slot {sl.group(1)} ({sl.group(2)})" if sl else '')
            d.text((x,y+26+ch+26+n_*17),txt,fill=SUB,font=f(13,False))
    im.save(path); return im.size
def sheet3(path):
    S=4; w,h=44,40; cw,ch=w*S,h*S; g=10; cols=5
    W=cols*cw+(cols+1)*g; H=48+2*(ch+66)
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'ANA 4x: text tight to the A1 line, left edge (rows 40-80)',f(22))
    for ri,mode in enumerate(('team','rink')):
        y=44+ri*(ch+66)
        for ci,(key,lab,adj) in enumerate(__import__('ana_tight').OPTS):
            x=g+ci*(cw+g); v=T[(mode,key)]
            im.paste(Image.fromarray(v['r']['out'][40:80,0:44]).resize((cw,ch),Image.NEAREST),(x,y+24))
            short={'keep':'A. Source placement','shift1':'B. Nudge away 1 px','shift2':'C. Nudge away 2 px','sq90':'D. Squeeze 0.90','sq80':'E. Squeeze 0.80'}[key]
            ct(d,x+cw/2,y-2,('TEAM' if mode=='team' else 'RINK'),f(14),SUB); ct(d,x+cw/2,y+12,short,f(14))
            ct(d,x+cw/2,y+26+ch,f"{tcount(v['n'])}",f(14),OK)
            ct(d,x+cw/2,y+44+ch,f"text px in line rows: {v['in_rows']}",f(13,False),SUB if v['in_rows']==0 else OVER)
    im.save(path); return im.size
if __name__=='__main__':
    print(sheet1('ana_source_team_rink_2x.png'),sheet2('ana_jerseys_team_3x.png'),sheet3('ana_text_line_closeup_4x.png'))
