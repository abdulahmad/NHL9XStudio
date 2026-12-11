"""Abdul's rule (Dec 10): the red line draws OVER the centre circle. In rows 45-50 every ring pixel takes the red line.
Rail rows (45-46, 49-50) and the ring's own columns take the red of the continued patterned line at that column (rail colour
if that pixel of the pattern is not red)."""
import numpy as np
ICE=(144,255,255)
def is_red(c):
    c=tuple(int(v) for v in c); return c[0]>c[2]+20 and c[0]>c[1]+20
def line_over_circle(out,ringcov,pattern,red_solid):
    """ring pixels (coverage > 0.5) in the band rows 45-50 become one solid dark red, so the circle reads red across the whole band"""
    out=out.copy(); n=0
    for y in range(45,51):
        for x in np.where(ringcov[y]>0.5)[0]:
            out[y,x]=red_solid; n+=1
    return out,n
