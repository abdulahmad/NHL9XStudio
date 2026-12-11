import sys; sys.path.insert(0,'/workspace/tor-leaf/det')
import det_run2 as A, det_build as B, numpy as np
def white_borrow(r,jersey):
    """(ii) rink-white borrow for the lost source-white logo px: a tile may move to the rink palette only if all its other art colours are in the rink palette
    (and it is not a line tile). Divide check: reject if >25% of the white-logo tiles share a tile with team-palette-only art."""
    out=r['out'].copy(); tp=dict(r['tp']); WL=r['WL']
    rset=set(tuple(int(v) for v in c) for c in B.cols(B.RINKW)); white=(255,255,255)
    ok=[];blocked=[];tot=0
    for ty in range(12):
        for tx in range(16):
            sl=(slice(ty*8,ty*8+8),slice(tx*8,tx*8+8))
            if not WL[sl].any(): continue
            tot+=1
            other={tuple(int(v) for v in c) for c in out[sl][~WL[sl]]}
            linet=ty in (5,6)
            if (other<=rset) and not linet: ok.append((tx,ty))
            else: blocked.append((tx,ty))
    share=len(blocked)/max(tot,1)
    allowed = share<=0.25
    if allowed:
        for (tx,ty) in ok:
            sl=(slice(ty*8,ty*8+8),slice(tx*8,tx*8+8))
            m=WL[sl]; o=out[sl]; o[m]=white; tp[(tx,ty)]='rink'
    return dict(total=tot,ok=len(ok),blocked=len(blocked),share=share,allowed=allowed,out=out if allowed else r['out'].copy(),tp=tp)
