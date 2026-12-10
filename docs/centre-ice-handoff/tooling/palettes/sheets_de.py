"""python3 sheets_de.py : BOS detail sheets (palettes/../review/bos_<j>_de.png) + review/<team>_best.png for every team in de/picks.pkl"""
import pickle,numpy as np,sys
from PIL import Image,ImageDraw,ImageFont
D='/workspace/tor-leaf/palettes/de/'; O='/workspace/tor-leaf/review/'
P=pickle.load(open(D+'picks.pkl','rb'))
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
f=lambda s,b=True: ImageFont.truetype(FB if b else FR,s)
BG=(248,249,252); INK=(10,10,30); SUB=(40,40,70); BLUE=(0,70,160); PUR=(110,40,150)
NAME={'bos':'BOS','buf':'BUF','fla':'FLA','nyr':'NYR','sj':'SJS','van':'VAN','vgk':'VGK','ana':'ANA','dal':'DAL','det':'DET'}
def ct(d,x,y,t,fn,col=INK): w=d.textlength(t,font=fn); d.text((x-w/2,y),t,fill=col,font=fn)
def up(a,s): return Image.fromarray(np.asarray(a).astype(np.uint8)).resize((a.shape[1]*s,a.shape[0]*s),Image.NEAREST)
def vlabel(v):
    if v=='team': return 'team-lock'
    if v=='rink': return 'rink-lock'
    if v=='auto_team': return 'auto (team start, borrow)'
    if v=='auto_rink': return 'auto (rink start)'
    l,t=v.split(','); return f"logo+ring {l[2:]}, text {t[2:]}"
def oname(o): return f'({o[0]})'+(f'+hue{o[1]}' if o[1] else '')
def review(t):
    js=[]
    for (tt,j),p in P.items():
        if tt!=t: continue
        js.append((j,p,None))
        for st,ic in p.get('ice',{}).items():
            if ic['verdict'] in ('WINS','close') and ic['ndiff']>=30: js.append((j,p,(st,ic)))
    S=2; cw,ch=256,192; g=14; cols=3; rows=(len(js)+cols-1)//cols; W=cols*cw+(cols+1)*g; rh=ch+104
    H=62+rows*rh+6
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,f'{NAME[t]}: best build per jersey (dE auto-pick)',f(22))
    ct(d,W/2,38,'dE = pixel-weighted CIE76 Lab vs source art; tiles vs 113; ice fallback shown where it wins/is close',f(12,False),SUB)
    for i,(j,p,ic) in enumerate(js):
        r,c=divmod(i,cols); x=g+c*(cw+g); y=62+r*rh; r0=p['row']
        if ic is None:
            ct(d,x+cw/2,y,j.upper(),f(17)); a=p['img']; l1=f"pick: {vlabel(p['var'])}"; l2=f"conversion {oname(p['opt'])}"; l3=f"dE {p['dE']:.2f} · {p['tiles']} tiles"; l4='flips current default' if r0['flip'] else ''; col=BLUE
        else:
            st,i2=ic; ct(d,x+cw/2,y,j.upper()+' · ice fallback',f(17),PUR); a=i2['img']; l1=f"{st.upper()} ICE: white logo px = ice ({'WINS' if i2['verdict']=='WINS' else 'close'})"; l2=f"base build: {vlabel(i2['variant'])}"; l3=f"dE {i2['dE']:.2f} (+1.0 penalty) · {i2['tiles']} tiles"; l4=f"normal pick dE {p['dE']:.2f}"; col=PUR
        im.paste(up(a,S),(x,y+22)); d.rectangle([x-1,y+21,x+cw,y+22+ch],outline=(120,120,140))
        ct(d,x+cw/2,y+22+ch+4,l1,f(12),col); ct(d,x+cw/2,y+22+ch+22,l2,f(12,False),SUB); ct(d,x+cw/2,y+22+ch+40,l3,f(13),INK)
        if l4: ct(d,x+cw/2,y+22+ch+58,l4,f(12,False),PUR if ic is None else SUB)
    im.save(O+f'{t}_best.png'); return im.size
def bos_detail(j):
    R=pickle.load(open(D+'bos.pkl','rb')); res=R['res']; src=R['src']; p=P[('bos',j)]; o=p['opt']
    S=2; cw,ch=256,192; g=14; W=3*cw+4*g; H=96+ch+70
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im); ct(d,W/2,8,f'BOS {j.upper()}: source vs rink-lock vs team-lock',f(22))
    ct(d,W/2,36,f'conversion {oname(o)}; full circle: logo + ring + text from ONE palette',f(13,False),SUB)
    panels=[('Source art',src,None,None)]+[(lk+'-lock',res[(j,lk,o[0],o[1])]['img'],res[(j,lk,o[0],o[1])]['dE'],res[(j,lk,o[0],o[1])]['tiles']) for lk in ('rink','team')]
    for i,(t,a,e,n) in enumerate(panels):
        x=g+i*(cw+g); pick=(e is not None and t.startswith(p['var']))
        ct(d,x+cw/2,58,t+('  — PICK' if pick else ''),f(17),BLUE if pick else INK); im.paste(up(a,S),(x,92))
        if e is not None:
            if pick: d.rectangle([x-4,88,x+cw+3,92+ch+3],outline=BLUE,width=3)
            ct(d,x+cw/2,92+ch+10,f'dE {e:.2f}',f(16),INK); ct(d,x+cw/2,92+ch+32,f'{n} tiles ({n-113:+d} vs 113)',f(14,False),SUB)
        else: ct(d,x+cw/2,92+ch+10,'repo art + photo slivers',f(14,False),SUB)
    im.save(O+f'bos_{j}_de.png'); return im.size
if __name__=='__main__':
    for t in NAME:
        if any(k[0]==t for k in P): print(t,review(t))
    for j in [k[1] for k in P if k[0]=='bos']: print('bos',j,bos_detail(j))
