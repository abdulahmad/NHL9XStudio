from v3lib import *
M=MASK;H_,W_=M.shape
dist=ndi.distance_transform_cdt(~M,metric='taxicab')
runs=[]  # list of (axis, set of outside? ) each run: edges as list of (outside coords parallel)
def add_runs(cells):
    return
# horizontal boundary runs: for each boundary row between tile rows r-1 and r
for rb in range(13):
    y=rb*8
    segs=[]
    x=0
    while x<W_:
        above=M[y-1,x] if rb>0 else False
        below=M[y,x] if rb<12 else False
        if above!=below:
            x2=x
            while x2<W_:
                a2=M[y-1,x2] if rb>0 else False
                b2=M[y,x2] if rb<12 else False
                if a2==b2 or a2!=above: break
                x2+=1
            # run from x to x2-1; outside side
            runs.append(('h',y,x,x2,'above' if above else 'below'))
            x=x2
        else: x+=1
for cb in range(17):
    x=cb*8
    y=0
    while y<H_:
        left=M[y,x-1] if cb>0 else False
        right=M[y,x] if cb<16 else False
        if left!=right:
            y2=y
            while y2<H_:
                l2=M[y2,x-1] if cb>0 else False
                r2=M[y2,x] if cb<16 else False
                if l2==r2 or l2!=left: break
                y2+=1
            runs.append(('v',x,y,y2,'left' if left else 'right'))
            y=y2
        else: y+=1
if __name__=='__main__':
    for r in runs: print(r)
    print(len(runs))

def clip_depths(full):
    logo=full>0;clip=logo&~M
    ds=[]
    for kind,c,a0,a1,inside in runs:
        dep=0;gap=0
        for d in range(1,13):
            if kind=='h':
                y=c-d if inside=='below' else c+d-1
                if y<0 or y>=H_: break
                hit=bool(clip[y,a0:a1].any())
            else:
                x=c-d if inside=='right' else c+d-1
                if x<0 or x>=W_: break
                hit=bool(clip[a0:a1,x].any())
            if hit: dep=d;gap=0
            else:
                gap+=1
                if gap>=2: break   # stop once past the clipped lobe
        ds.append(dep)
    return ds,clip
