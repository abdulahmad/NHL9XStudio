import numpy as np
from PIL import Image, ImageDraw, ImageFont
OUT='/workspace/tor-leaf/native/natives_out'
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FR='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
f=lambda s,b=True: ImageFont.truetype(FB if b else FR,s)
ICE=(144,255,255)
def layer(p): return Image.open(p).convert('RGBA')
def panel(W,H,names,line_y0,t,root=OUT,lroot=None):
    bg=Image.new('RGBA',(W,H),ICE+(255,))
    ln=layer(f'{lroot or root}/line/{t}.png' if not lroot else f'{lroot}/{t}.png'); bg.alpha_composite(ln,(W//2-128,line_y0),) if False else None
    # line layer is 256 wide, dot at x=128 -> centre; crop to canvas
    full=Image.new('RGBA',(W,H),(0,0,0,0)); full.paste(ln,(W//2-128,line_y0))
    for n in names[:1]: bg.alpha_composite(layer(f'{root}/{n}/{t}.png'))
    for n in names[1:]: bg.alpha_composite(layer(f'{root}/{n}/{t}.png'))
    bg.alpha_composite(full)
    return bg.convert('RGB')
def sheet(t,root,path,title,sc=2,lroot=None,lroot_big=None):
    P=[('1. Realistic',panel(116,94,['rgba'],44,t,root,lroot),'rgba'),
       ('2. Realistic + arena text',panel(116,94,['rgba','text'],44,t,root,lroot),'rgba + text'),
       ('3. Realistic, to scale (+text)',panel(164,130,['big','big/text'],62,t,root,lroot_big or lroot),'big + big/text')]
    g=24; ws=[im.width*sc for _,im,_ in P]; W=sum(ws)+g*4; Hm=max(im.height*sc for _,im,_ in P)
    H=70+Hm+90; s=Image.new('RGB',(W,H),(248,249,252)); d=ImageDraw.Draw(s)
    def ct(x,y,tx,fn,col=(10,10,30)): w=d.textlength(tx,font=fn); d.text((x-w/2,y),tx,fill=col,font=fn)
    ct(W/2,12,title,f(28)); x=g
    for (lab,im,sub),w in zip(P,ws):
        ct(x+w/2,56,lab,f(19)); s.paste(im.resize((w,im.height*sc),Image.NEAREST),(x,86))
        ct(x+w/2,86+Hm+10,f'{t}  ({sub})  {im.width}x{im.height}',f(17,False),(40,40,70)); x+=w+g
    s.save(path); return s.size
if __name__=='__main__':
    print(sheet('CHI',OUT,'/workspace/tor-leaf/native/chi_native_contact_sheet.png','CHI native (new) with hollow line layer, 2x',lroot=OUT+'/line_hollow'))
    print(sheet('DET',OUT,'/workspace/tor-leaf/det/det_native_contact_sheet.png','DET native sources (repo files + hollow line layer), 2x',lroot=OUT+'/line_hollow'))
    print(sheet('ANA',OUT,'/workspace/tor-leaf/ana/ana_native_contact_sheet.png','ANA native sources (repo files + hollow line layer), 2x',lroot=OUT+'/line_hollow'))
    print(sheet('TOR',OUT,'/workspace/tor-leaf/native/tor_native_contact_sheet.png','TOR native sources (repo files), 2x on ice'))
    SRC='/workspace/tor-leaf/native/studio-main/leagues/current/art/ice'
    print(sheet('CHI',SRC,'/workspace/tor-leaf/native/chi_native_OLD_contact_sheet.png','CHI native sources (current repo), 2x on ice'))
