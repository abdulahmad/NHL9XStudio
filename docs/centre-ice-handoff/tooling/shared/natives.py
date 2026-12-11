"""python3 natives.py BOS|BUF : rebuild native layers from the thefaceoff photo; writes native/natives_out/{big,big/text,rgba,text,line_hollow}/<T>.png + contact sheet"""
import sys; T=sys.argv[1].upper(); t=T.lower()
sys.path.insert(0,'/workspace/tor-leaf/shared'); sys.path.insert(0,'/workspace/tor-leaf/'+t); sys.path.insert(0,'/workspace/tor-leaf/native')
import importlib, numpy as np, shutil, os, rec
from PIL import Image
FN={'SJ':'SJS'}.get(T,T)   # repo/out file code
S=importlib.import_module(t+'_src'); B=importlib.import_module(t+'_build')
REPO='/workspace/tor-leaf/native/studio-main/leagues/current/art/ice/'; OUT='/workspace/tor-leaf/native/natives_out/'
og=np.array(Image.open(REPO+f'big/{FN}.png').convert('RGBA')).astype(float)
rgb,al=rec.native_big(B.S,B.S.photo_reg,og[...,:3],og[...,3]/255)
big=np.dstack([rgb,al*255]).clip(0,255).astype(np.uint8)
os.makedirs(OUT+'big/text',exist_ok=True)
Image.fromarray(big,'RGBA').save(OUT+f'big/{FN}.png')
shutil.copy(REPO+f'big/text/{FN}.png',OUT+f'big/text/{FN}.png')
pm=big.astype(float); pm[...,:3]*=pm[...,3:]/255
r=np.array(Image.fromarray(pm.astype(np.uint8),'RGBA').resize((116,94),Image.BOX)).astype(float)
ra=r[...,3:]/255; sm=np.dstack([np.where(ra>0,r[...,:3]/np.maximum(ra,1e-6),0),r[...,3:]]).clip(0,255).astype(np.uint8)
Image.fromarray(sm,'RGBA').save(OUT+f'rgba/{FN}.png')
shutil.copy(REPO+f'text/{FN}.png',OUT+f'text/{FN}.png')
ln=np.array(Image.open(REPO+f'line/{FN}.png').convert('RGBA'))
if T in ('FLA','SJ','VAN','VGK'):     # repo line is SOLID; photo: solid outside the circle, hollow inside it (rails stay, interior rows 2-3 transparent within the SMALL (rgba) circle half-width 42.5; the big circle (59) is wider so its outer 17 px per side stay solid)
    xs=np.arange(256)+.5; inside=np.abs(xs-128.0)<42.5; ln[2:4][:,inside]=0
if T=='NYR':     # real line is SOLID with white squares = repo line as-is
    os.makedirs(OUT+'line',exist_ok=True); Image.fromarray(ln,'RGBA').save(OUT+f'line/{FN}.png')
    import sheet_native as N
    print(N.sheet(FN,OUT,f'/workspace/tor-leaf/{t}/{t}_native_contact_sheet_v2.png',f'{T} native v2 (gap rebuilt from photo, repo solid line), 2x')); sys.exit()
os.makedirs(OUT+'line_hollow',exist_ok=True)
BIGL=None
if T in ('SJ','VAN','VGK'):      # one hollow line layer per logo size: the hollow must end at each logo's own circle (rgba +-42.5, big +-59.07)
    lb=np.array(Image.open(REPO+f'line/{FN}.png').convert('RGBA')); lb[2:4][:,np.abs(xs-128.0)<59.07]=0
    os.makedirs(OUT+'line_hollow_big',exist_ok=True); Image.fromarray(lb,'RGBA').save(OUT+f'line_hollow_big/{FN}.png'); BIGL=OUT+'line_hollow_big'
Image.fromarray(ln,'RGBA').save(OUT+f'line_hollow/{FN}.png'); Image.fromarray(ln,'RGBA').save('/workspace/tor-leaf/%s/line_hollow_%s.png'%(t,T))
import sheet_native as N
print(N.sheet(FN,OUT,f'/workspace/tor-leaf/{t}/{t}_native_contact_sheet_v2.png',f'{T} native v2 (rebuilt from photo), 2x',lroot=OUT+'line_hollow',lroot_big=BIGL))
