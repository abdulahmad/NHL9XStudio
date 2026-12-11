import sys; sys.path.insert(0,'/workspace/tor-leaf/chi')
from chi_lib import *
LOGO_SLOTS=[14,1,8,12,6,7,11,13]   # orange, dark grey, light grey, red, pinks, dark reds
TEXT_HOME=[1]                     # dark grey (nearest to source blue)
RING_HOME=7                       # $066A
TEXT_RINK=[7]                     # rink dark grey $0444
RING_RINK=10                      # rink red $064C
A1_HOME={'g':8,'p':6,'L':6,'D':7}
A1C_HOME={n:tuple(int(x) for x in rgbw(CHI_HOME[s])) for n,s in A1_HOME.items()}
A1C_TOR=A1C   # TOR home A1 colours (rink-mode line stays as in v15/v16)
def render_logo(sx,sy,s=1.0,slots=LOGO_SLOTS):
    p=sample_src(lrgb,logo_a,sx,sy,s)
    p.pal=pal_rgb(CHI_HOME,slots)
    return m4(p)[:2]
def render_text(sx,sy,W,slots):
    p=sample_src(trgb,ta,sx,sy,1.0,top_only=True)
    p.pal=pal_rgb(W,slots)
    res,dr,_=m3(p)
    return rot180(res,dr)
RING_RED_TEAM=np.array(rgbw(CHI_HOME[RING_HOME]))
RING_RED_RINK=np.array(rgbw(RINKW[RING_RINK]))
DOT_TEAM=np.array(rgbw(CHI_HOME[15]))
DOT_RINK=np.array(rgbw(RINKW[11]))
def draw_line_c(out,mask,A1c):
    for y,ry in ((45,0),(46,1),(49,4),(50,5)):
        for x in np.where(mask[y])[0]: out[y,x]=A1c[opt3.REPN[ry][(x+opt3.SH)%8]]
def compose_team_chi(Lres,Lop,Rest,Rop,D):
    out=base.copy(); out[RING]=ICE; Dm=tmask(D); out[Dm]=ICE
    ld=Lop&Dm; out[ld]=Lres[ld]
    ln=line_px(16,112); draw_line_c(out,ln,A1C_HOME)
    out[DOT]=DOT_TEAM
    out[RINGN]=RING_RED_TEAM
    out[Rop]=Rest[Rop]
    return out,dict(leaf=ld,line=ln,ring=RINGN&~Rop,text=Rop)
def compose_rink_chi(Lres,Lop,Rest,Rop):
    out=base.copy(); out[M]=ICE; d=Lop&M; out[d]=Lres[d]
    ln=np.zeros((96,128),bool)
    for y in LINE_ROWS: ln[y]=M[y]
    draw_line_c(out,ln,A1C_TOR)
    out[DOT]=DOT_RINK
    out[RING]=RING_RED_RINK
    out[Rop]=Rest[Rop]
    return out,dict(leaf=d,line=ln,ring=RING&~Rop,text=Rop)
