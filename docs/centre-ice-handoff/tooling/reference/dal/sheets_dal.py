import sys; sys.path.insert(0,'/workspace/tor-leaf/dal')
import numpy as np, pickle
from PIL import Image, ImageDraw, ImageFont
import dal_run as A, dal_build as B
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
def tcount(n): d=n-113; return f"{n} tiles ({'+' if d>0 else ''}{d} vs 113)"
def up(a,S): return Image.fromarray(a.astype(np.uint8)).resize((a.shape[1]*S,a.shape[0]*S),Image.NEAREST)
R={}
for j in B.JER: R['team_'+j]=A.build('team',j,'d')
R['rink']=A.build('rink','home','d')
SRC=source_view(*B.CL.axis_scales(96,76))
def sheet1(path):
    S=2; cw,ch=128*S,96*S; g=14; W=3*cw+4*g; H=48+ch+140
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'DAL: source vs team mode vs rink mode',f(24))
    P=[('Source (registered)',SRC,'repo big + big/text'),('Team mode (home)',R['team_home']['out'],tcount(R['team_home']['a']['unique'])),('Rink mode',R['rink']['out'],tcount(R['rink']['a']['unique']))]
    for i,(t,a,s) in enumerate(P):
        x=g+i*(cw+g); ct(d,x+cw/2,42,t,f(18)); im.paste(up(a,S),(x,68))
        ct(d,x+cw/2,68+ch+6,s,f(16),OK)
    y=68+ch+34
    ct(d,W/2,y,'anti-aliased grey ring in both modes; text (d); 0 palette conflicts',f(15,False),SUB)
    ct(d,W/2,y+22,'patterned line = in-game pattern continued (period 24); hollow interior ice;',f(14,False),SUB)
    ct(d,W/2,y+40,'red line drawn over the ring at both crossings',f(14,False),SUB)
    ct(d,W/2,y+58,'ring crosses the red line as solid red; ladder step 1 (text mirror) only on home, away, alt2 (over 113 without it)',f(14,False),SUB)
    im.save(path); return im.size
def sheet2(path):
    S=3; cw,ch=128*S,96*S; g=14
    js=[('home','team_home','home'),('away','team_away','away'),('alt1','team_alt1','alt1'),('alt2','team_alt2','alt2')]
    W=2*cw+3*g; rowh=30+ch+28+4*17+16; H=56+2*rowh
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'DAL team mode, one panel per jersey palette',f(24)); ct(d,W/2,36,'home / away / alt1 / alt2; anti-aliased grey ring; text (d); budget 113',f(15,False),SUB)
    import re
    for i,(lab,k,jk) in enumerate(js):
        r_,c_=divmod(i,2); x=g+c_*(cw+g); y=58+r_*rowh; res=R[k]
        ct(d,x+cw/2,y,f"{lab.upper()}  {tcount(res['a']['unique'])}, {len(res['conf'])} conflicts",f(17))
        im.paste(up(res['out'],S),(x,y+26))
        for n_,col in enumerate(B.cols(B.JER[jk])): d.rectangle([x+n_*24,y+26+ch+4,x+n_*24+22,y+26+ch+22],fill=col,outline=(0,0,0))
        for n_,e in enumerate(('logo','ring','grey','orange')):
            p,step,note=res['dec'][e]; nm={'grey':'grey text','orange':'pink marks'}.get(e,e)
            sl=re.search(r'slot (\d+) \(([^)]*)\)',note.split('->')[-1])
            txt=f"{nm}: {p} palette, step {step}"+(f", slot {sl.group(1)} ({sl.group(2)})" if sl else '')
            rt=res.get('ring_tiles')
            if rt and e=='ring':
                rc=tuple(int(v) for v in B.nearest_slot(B.RINKW,B.KEY['ring'])[2])
                tm_={'home':'52/206 dither','alt1':'87'}[jk]
                txt=f"ring: rink grey {rc[0]} x{rt['total']-rt['team_left']} tiles; team {tm_} x{rt['team_left']}"
            elif e=='ring' and False: pass
            d.text((x,y+26+ch+26+n_*17),txt,fill=SUB,font=f(13,False))
    im.save(path); return im.size
def sheet3(path):
    S=4; w,h=26,40; cw,ch=w*S,h*S; g=40
    P=[('Source',SRC),('Team home',R['team_home']['out']),('Team away',R['team_away']['out']),('Team alt1',R['team_alt1']['out']),('Team alt2',R['team_alt2']['out']),('Rink mode',R['rink']['out'])]
    # two rows of 3 panels: left side of ring (x 6..32) and right side? show left crossing only per panel, 6 panels = 2 rows
    cols=3; W=cols*cw+(cols+1)*g; H=50+2*(ch+40)
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,'DAL 4x: grey ring AA + red-line crossing',f(20))
    for i,(lab,a) in enumerate(P):
        r_,c_=divmod(i,3); x=g+c_*(cw+g); y=46+r_*(ch+40)
        ct(d,x+cw/2,y,lab,f(16)); im.paste(up(a[30:70,6:32],S),(x,y+22))
    im.save(path); return im.size
if __name__=='__main__':
    print(sheet1('dal_source_team_rink_2x_v2.png'),sheet2('dal_jerseys_team_3x_v2.png'),sheet3('dal_ring_closeup_4x_v2.png'))
    pickle.dump({k:dict(n=v['a']['unique'],conf=len(v['conf'])) for k,v in R.items()},open('dal_sheet_counts.pkl','wb'))
