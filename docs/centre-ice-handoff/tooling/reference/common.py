import numpy as np
from PIL import Image, ImageDraw, ImageFont
R='/cursor/stores/bc-61ad68d4-ef42-4ceb-8492-e96c50eb157f/media/centre-ice-genesis-ten-2026-12-09/tor-refs/'
def font(s,bold=True):
    return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf'%('-Bold' if bold else ''),s)
def checker(w,h,c=16):
    yy,xx=np.mgrid[0:h,0:w]
    m=((xx//c+yy//c)%2)==0
    a=np.where(m,255,205).astype(np.uint8)
    return np.dstack([a,a,a])
def on_checker(rgb,al,c=16):
    h,w=al.shape
    bg=checker(w,h,c).astype(float)
    a=al[...,None]
    return Image.fromarray((rgb*a+bg*(1-a)).clip(0,255).astype(np.uint8))
def labelled(im,title,sub,W=1000,pixel=False,minw=860,maxscale=4):
    pad=10
    tw=W-2*pad
    if im.width>tw:
        im=im.resize((tw,int(im.height*tw/im.width)),Image.LANCZOS)
    else:
        sc=min(maxscale,max(1,int((minw-2*pad)//im.width))) if pixel else min(2,(tw)/im.width)
        if pixel: im=im.resize((im.width*sc,im.height*sc),Image.NEAREST)
        elif sc>1: im=im.resize((int(im.width*sc),int(im.height*sc)),Image.LANCZOS)
    hh=40+22*len(sub)+10
    out=Image.new('RGB',(max(im.width,minw-2*pad)+2*pad,im.height+hh+pad),(248,249,252))
    d=ImageDraw.Draw(out)
    d.text((pad,6),title,fill=(20,20,30),font=font(22))
    y=38
    for line in sub:
        d.text((pad,y),line,fill=(50,50,70),font=font(15,False)); y+=22
    out.paste(im,(pad,hh))
    return out

def idx_to_rgb(f,PAL):
    im=np.zeros(f.shape+(3,),np.uint8)
    for k,c in PAL.items(): im[f==k]=c
    return im
def grid_overlay(im,scale,magenta_grid,crest=None):
    d=ImageDraw.Draw(im)
    W,H=im.size
    for x in range(0,W+1,8*scale): d.line([(min(x,W-1),0),(min(x,W-1),H-1)],fill=(80,80,96))
    for y in range(0,H+1,8*scale): d.line([(0,min(y,H-1)),(W-1,min(y,H-1))],fill=(80,80,96))
    for ty in range(magenta_grid.shape[0]):
        for tx in range(magenta_grid.shape[1]):
            if magenta_grid[ty,tx]:
                x0,y0=tx*8*scale,ty*8*scale
                d.rectangle([x0,y0,x0+8*scale-1,y0+8*scale-1],outline=(255,0,255))
    if crest:
        for tx,ty in crest:
            x0,y0=tx*8*scale,ty*8*scale
            d.rectangle([x0,y0,x0+8*scale-1,y0+8*scale-1],outline=(255,128,0))
    return im
