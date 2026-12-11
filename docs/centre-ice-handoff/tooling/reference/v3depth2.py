from v3depth import *
def edge_depths(full):
    """For each clipped logo px, depth = distance to the nearest MASK pixel along the axis perpendicular
    to the mask edge it faces (min over the horizontal and vertical directions that reach the mask)."""
    clip=(full>0)&~M
    info=[]
    ys,xs=np.where(clip)
    for y,x in zip(ys.tolist(),xs.tolist()):
        cand=[]
        # vertical: look down / up
        for dy in (1,-1):
            k=1
            while 0<=y+dy*k<H_:
                if M[y+dy*k,x]: cand.append(('row',k));break
                k+=1
        for dx in (1,-1):
            k=1
            while 0<=x+dx*k<W_:
                if M[y,x+dx*k]: cand.append(('col',k));break
                k+=1
        d=min(c[1] for c in cand) if cand else 99
        info.append((x,y,d))
    return info,clip
