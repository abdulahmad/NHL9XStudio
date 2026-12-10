"""python3 natives_dad.py DAL|ANA|DET : rebuild native layers (Dec 10 redo). DAL/ANA: gap rebuilt from thefaceoff photo (shared/rec.py); DET: gap continued from source rows.
Writes native/natives_out/{big,big/text,rgba,text,line_hollow,line_hollow_big}/<T>.png + <t>/<t>_native_contact_sheet_v2.png"""
import sys; T=sys.argv[1].upper(); t=T.lower()
sys.path.insert(0,'/workspace/tor-leaf/shared'); sys.path.insert(0,'/workspace/tor-leaf/native')
import importlib.util, numpy as np, shutil, os, rec
from PIL import Image
SRC={'DET':'det/an_src.py'}.get(T,f'{t}/{t}_src.py')
spec=importlib.util.spec_from_file_location('src','/workspace/tor-leaf/'+SRC); S=importlib.util.module_from_spec(spec); spec.loader.exec_module(S)
REPO='/workspace/tor-leaf/native/studio-main/leagues/current/art/ice/'; OUT='/workspace/tor-leaf/native/natives_out/'
PH={'DAL':'dal/refs/DAL_tf_3003ec5b395d4dd3bafbc62972adbf3c.jpg','ANA':'ana/refs/ANA_tf_759f00e50af548ff9449adea4de34ff7.jpg'}
og=np.array(Image.open(REPO+f'big/{T}.png').convert('RGBA')).astype(float)
if T in PH:
    lr,la,info,Rc=rec.recover(S,PH[T],'grey' if T=='DAL' else 'blue',drop_spanning_first=True)
    print('recover',{k:info[k] for k in ('fit_err','photo_bbox','src_bbox','rails')})
    rgb,al=rec.native_big(S,Rc,og[...,:3],og[...,3]/255)
else:   # DET: continue source rows above/below the gap (rows 60..69) inside the ring band
    rgb=og[...,:3].copy(); al=og[...,3].copy()/255
    for y in range(rec.GA,rec.GB+1):
        yr=rec.GA-1 if y<=64 else rec.GB+1
        rgb[y]=rgb[yr]; al[y]=al[yr]
    cx,cy=82.05,64.93; yy,xx=np.mgrid[0:130,0:164]
    out=np.sqrt(((xx+.5-cx)/59.07)**2+((yy+.5-cy)/47.22)**2)>1.06
    rows=(yy>=rec.GA)&(yy<=rec.GB)&out
    rgb[rows]=og[...,:3][rows]; al[rows]=og[...,3][rows]/255
if T in ('DAL','ANA'):   # photo ice is opaque white: make recovered gap px transparent where the source rows above AND below the gap are transparent (inside the ring)
    cx,cy=82.05,64.93; yy,xx=np.mgrid[0:130,0:164]
    ri=np.sqrt(((xx+.5-cx)/56.9)**2+((yy+.5-cy)/45.5)**2)
    for y in range(rec.GA,rec.GB+1):
        m=(ri[y]<0.99)&(og[59,:,3]<20)&(og[70,:,3]<20); al[y][m]=0
    red=(rgb[...,0]>150)&(rgb[...,0]-rgb[...,1]>40)&(abs(rgb[...,1]-rgb[...,2])<45)&(al>0.1)
    for y,x in zip(*np.where(red&(yy>=rec.GA)&(yy<=rec.GB)&(ri<0.99))):   # photo rail residue on the logo edge: continue the source rows above/below
        rgb[y,x]=(og[59,x,:3]+og[70,x,:3])/2; al[y,x]=(og[59,x,3]+og[70,x,3])/2/255
if T=='DET':   # keep the original centre dot in the logo layer
    dm=(og[...,3]>20)&(og[...,2]>170)&(og[...,2]-og[...,0]>100)&(yy>=rec.GA)&(yy<=rec.GB)&(np.abs(xx+.5-82.05)<7)
    rgb[dm]=og[...,:3][dm]; al[dm]=og[...,3][dm]/255
if T=='ANA':   # photo blob on the right inside the ring (x 120-123, rows 61-68): the source has nothing there below row 60 -> transparent.
    # row 60 is the source's partial AA row of its own small grey speck (rows 58-60): keep the source row 60
    al[61:69,120:124]=0
    rgb[60,120:124]=og[60,120:124,:3]; al[60,120:124]=og[60,120:124,3]/255
big=np.dstack([rgb,al*255]).clip(0,255).astype(np.uint8)
for d in ('big','big/text','rgba','text','line_hollow','line_hollow_big'): os.makedirs(OUT+d,exist_ok=True)
Image.fromarray(big,'RGBA').save(OUT+f'big/{T}.png')
shutil.copy(REPO+f'big/text/{T}.png',OUT+f'big/text/{T}.png')
pm=big.astype(float); pm[...,:3]*=pm[...,3:]/255
r=np.array(Image.fromarray(pm.astype(np.uint8),'RGBA').resize((116,94),Image.BOX)).astype(float)
ra=r[...,3:]/255; sm=np.dstack([np.where(ra>0,r[...,:3]/np.maximum(ra,1e-6),0),r[...,3:]]).clip(0,255).astype(np.uint8)
Image.fromarray(sm,'RGBA').save(OUT+f'rgba/{T}.png')
shutil.copy(REPO+f'text/{T}.png',OUT+f'text/{T}.png')
# line layers
base=np.array(Image.open(REPO+f'line/{T}.png').convert('RGBA'))
xs=np.arange(256)+.5
if T in ('DAL','ANA'):   # hollow inside the circle (rails stay, interior rows 2-3 transparent), DAL keeps the repo dot pattern outside; one layer per logo size
    for sub,hw in (('line_hollow',42.5),('line_hollow_big',59.07)):
        ln=base.copy(); ln[2:4][:,np.abs(xs-128.0)<hw]=0
        if T=='ANA':   # keep the centre dot
            dot=(np.abs(xs-128.0)<2.5); ln[2:4][:,dot]=base[2:4][:,dot]
        Image.fromarray(ln,'RGBA').save(OUT+f'{sub}/{T}.png')
if T=='DET':   # patterned line = real in-game 24-px template (base128.png x 40..63, rows 45..50) continued, doubled to the 256-wide native line; centre dot from the repo line
    b=np.array(Image.open('/workspace/tor-leaf/base128.png').convert('RGB')).astype(int)
    Tp=b[45:51,40:64]
    ln=np.zeros((6,256,4),np.uint8)
    for x in range(128):
        c=Tp[:,(x-40)%24]
        for dx in (0,1):
            ln[:,2*x+dx,:3]=c; ln[:,2*x+dx,3]=255
    ice=(ln[...,0]==144)&(ln[...,1]==255)&(ln[...,2]==255); ln[ice]=0     # ice in the pattern = transparent (shows the ice / logo below)
    dot=(np.abs(xs-128.0)<2.5)&(base[...,2]>150)&(base[...,0]<100); ln[dot]=base[dot]
    os.makedirs(OUT+'line_patterned',exist_ok=True); Image.fromarray(ln,'RGBA').save(OUT+f'line_patterned/{T}.png')
import sheet_native as N
LR=OUT+('line_patterned' if T=='DET' else 'line_hollow'); LB=OUT+('line_patterned' if T=='DET' else 'line_hollow_big')
print(N.sheet(T,OUT,f'/workspace/tor-leaf/{t}/{t}_native_contact_sheet_v2.png',f'{T} native v2 redo, 2x',lroot=LR,lroot_big=LB))
