import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from scipy.ndimage import map_coordinates
SRC='/workspace/tor-leaf/native/studio-main/leagues/current/art/ice/'
def rd(p):
    c=np.array(Image.open(SRC+p).convert('RGBA')).astype(float); return c[...,3]/255,c[...,:3]
la,lrgb=rd('big/BOS.png'); ta,trgb=rd('big/BOS.png')
ta,trgb=rd('big/text/BOS.png')
cx,cy=82.05,64.93
