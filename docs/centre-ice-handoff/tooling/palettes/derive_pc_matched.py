"""Derive Genesis fallback jersey palettes from the PC jerseys (Dec 10). Reads Studio leagues/<set>/colours.csv + pcjerseys.csv, writes colours_pc_matched.csv
(same format as colours.csv; only jersey slots 3,4,5,8,9,10,11,12,13 of rows that have a pcjerseys.csv row are changed; slots 0,1,2,6,7,14,15 and matchup rows kept).
usage: python3 derive_pc_matched.py [set=current]"""
import csv, sys, itertools
import numpy as np
SET=sys.argv[1] if len(sys.argv)>1 else 'current'
D='/workspace/tor-leaf/native/studio-main/leagues/%s/'%SET
LV=np.array([0,52,87,116,144,172,206,255],float)           # Genesis 3-bit levels (0BGR nibbles 0,2,..,E)
ZN=['forearm dark','forearm medium','forearm light','arm stripe 3 light','arm stripe 3 medium','arm stripe 3 dark','arm stripe 2 dark','arm stripe 2 medium','arm stripe 2 light','arm stripe 1 light','arm stripe 1 medium','arm stripe 1 dark','upper arm light','upper arm medium','upper arm dark','yoke corner','shoulder patch','yoke 3','yoke 1','yoke 2','goalie mask','jersey light','jersey medium','jersey dark','waist 1 odd','waist 1 even','waist 1 hidden','waist 2 light','waist 2 medium','waist 2 dark','waist 3 light','waist 3 medium','waist 3 dark','pants dark','pants stripe 2','pants stripe 1','pants medium','socks light','socks medium','socks dark','socks stripe 1 light','socks stripe 1 medium','socks stripe 1 dark','socks stripe 2 light','socks stripe 2 medium','socks stripe 2 dark','helmet medium','helmet dark']
Z={n:i for i,n in enumerate(ZN)}
# Genesis slot -> PC zone(s) that paint it (Sprite-Tagger palettes/pc_to_genesis_map.json); the FIRST zone is the slot's own colour, the rest are fallbacks if it is black/unused
SLOT={13:['jersey dark'],12:['jersey light'],11:['jersey medium'],
      3:['pants dark'],4:['pants medium'],5:['waist 3 light'],
      8:['arm stripe 1 dark','socks stripe 1 dark'],9:['arm stripe 1 light','arm stripe 1 medium','yoke 3'],10:['arm stripe 2 medium','arm stripe 2 light','yoke 1']}
def lab(c):
    c=np.asarray(c,float)/255; c=np.where(c>.04045,((c+.055)/1.055)**2.4,c/12.92)
    M=np.array([[.4124,.3576,.1805],[.2126,.7152,.0722],[.0193,.1192,.9505]]); x=M@c/np.array([.95047,1,1.08883])
    f=np.where(x>.008856,np.cbrt(x),7.787*x+16/116); return np.array([116*f[1]-16,500*(f[0]-f[1]),200*(f[1]-f[2])])
GEN=[(r,g,b) for r in LV for g in LV for b in LV]; GL=np.array([lab(c) for c in GEN])
def quant(rgb):
    rgb=np.asarray(rgb,float); mx,mn=rgb.max(),rgb.min()
    if mx>0 and (mx-mn)/mx<0.07:      # neutral stays neutral
        g=LV[np.argmin(abs(LV-rgb.mean()))]; return (g,g,g)
    return GEN[int(np.argmin(((GL-lab(rgb))**2).sum(1)))]
def word(c): return '0%X%X%X'%(int(np.argmin(abs(LV-c[2])))*2,int(np.argmin(abs(LV-c[1])))*2,int(np.argmin(abs(LV-c[0])))*2)   # 0BGR
def unword(w): v=int(w,16); return (LV[(v&15)//2],LV[((v>>4)&15)//2],LV[((v>>8)&15)//2])
def hexrgb(h): return tuple(int(h[i:i+2],16) for i in (0,2,4))
pc={}
for r in csv.DictReader(open(D+'pcjerseys.csv')): pc[(r['team'],r['jersey'])]=[hexrgb(h) for h in r['colours'].split()]   # 112 colours = sprite 0x90..0xFF (zones 0..47 first)
def dE(a,b): return float(np.linalg.norm(lab(a)-lab(b)))
def zc(pcc,n): return pcc[Z[n]]
def same(a,b): return dE(a,b)<22
def pick(pcc,groups,body,weights):
    """groups = [(zone triple prefix, ...)]: choose the non-body colour family by weighted vote over the groups' medium colours; return (group-prefix list whose medium is in the family)"""
    cand=[]
    for g,w in zip(groups,weights):
        m=zc(pcc,g+' medium') if (g+' medium') in Z else zc(pcc,g)
        if not same(m,body): cand.append((g,m,w))
    if not cand: return None
    votes=[]
    for g,m,w in cand:
        for v in votes:
            if same(v[0],m): v[1]+=w; v[2].append(g); break
        else: votes.append([m,w,[g]])
    best=max(votes,key=lambda v:v[1]); return best[2][0],best[0]
def ramp(pcc,g):
    n={ 'arm stripe 1':('arm stripe 1 dark','arm stripe 1 medium','arm stripe 1 light'),'arm stripe 3':('arm stripe 3 dark','arm stripe 3 medium','arm stripe 3 light'),
        'arm stripe 2':('arm stripe 2 dark','arm stripe 2 medium','arm stripe 2 light'),'waist 2':('waist 2 dark','waist 2 medium','waist 2 light'),
        'waist 3':('waist 3 dark','waist 3 medium','waist 3 light'),'socks stripe 1':('socks stripe 1 dark','socks stripe 1 medium','socks stripe 1 light'),
        'socks stripe 2':('socks stripe 2 dark','socks stripe 2 medium','socks stripe 2 light')}.get(g)
    return [zc(pcc,x) for x in n] if n else None
def derive(pcc,old):
    """old = 16 words -> 16 new words + info. Slot roles (Sprite-Tagger pc_to_genesis_map): 3/4/5 pants dark/med/light, 8/9 stripe ramp B dark/light, 10 colour C, 11/12/13 jersey med/light/dark"""
    new=list(old); info={}
    body=zc(pcc,'jersey medium')
    jl,jm,jd=zc(pcc,'jersey light'),body,zc(pcc,'jersey dark')
    new[12],new[11],new[13]=word(quant(jl)),word(quant(jm)),word(quant(jd))
    pd,pm=zc(pcc,'pants dark'),zc(pcc,'pants medium'); k=np.clip(np.array(jl,float)/np.maximum(np.array(jm,float),1),1,1.6)
    pl=tuple(min(255,float(x)) for x in np.array(pm,float)*k) if max(jl)>min(jm)*0 and sum(jl)>sum(jm) else pm
    new[3],new[4],new[5]=word(quant(pd)),word(quant(pm)),word(quant(pl))
    # ramp B (8 dark, 9 light): arm stripe 1 (weight 2), arm stripe 3, waist 2, socks stripe 1; none non-body -> body colours
    gB=['arm stripe 1','arm stripe 3','waist 2','socks stripe 1']; pk=pick(pcc,gB,body,[2,1,1,1])
    if pk: r=ramp(pcc,pk[0]); new[8],new[9]=word(quant(r[0])),word(quant(r[2])); info['B']=pk[0]
    else: new[8],new[9]=word(quant(jd)),word(quant(jm)); info['B']='body'
    gC=['arm stripe 2','socks stripe 2','waist 3']; pk=pick(pcc,gC,body,[2,1,0.5])
    if pk:
        r=ramp(pcc,pk[0]); cc=r[1]
        if min(r[2])>=240 and max(r[2])-min(r[2])<=14: cc=r[2]      # a white stripe stays real white (0EEE), not the medium shade (0CCC)
        new[10]=word(quant(cc)); info['C']=pk[0]
    else: new[10]=word(quant(jm)); info['C']='body'
    return new,info
if __name__=='__main__':
    out=[];rows=list(csv.reader(open(D+'colours.csv')))
    for r in rows[1:]:
        key=(r[0],r[1]); w=r[2].split()
        if key in pc and len(w)==16: w,_=derive(pc[key],w)
        out.append([r[0],r[1],' '.join(w)]+r[3:])
    with open('/workspace/tor-leaf/palettes/colours_pc_matched.csv','w',newline='') as f:
        wr=csv.writer(f,lineterminator='\n'); wr.writerow(rows[0]); wr.writerows(out)
    print(len(out),'rows; changed',sum(1 for a,b in zip(rows[1:],out) if a[2]!=b[2]))
