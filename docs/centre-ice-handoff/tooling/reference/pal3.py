import numpy as np
LEV=[0,52,87,116,144,172,206,255]
def w2rgb(w):
    b=(w>>9)&7;g=(w>>5)&7;r=(w>>1)&7
    return (LEV[r],LEV[g],LEV[b])
def rgb2w(c):
    r,g,b=[LEV.index(v) for v in c]
    return (b<<9)|(g<<5)|(r<<1)
HOME_TXT='0EE8 0222 0000 0600 0622 0844 088C 066A 0888 0AAA 0CCC 0600 0622 0200 048C 0A84'
HOME=[int(t,16) for t in HOME_TXT.split()]
HOMERGB=[w2rgb(w) for w in HOME]
if __name__=='__main__':
    for i,(w,c) in enumerate(zip(HOME,HOMERGB)): print(i,'$%04X'%w,c,'#%02X%02X%02X'%c)
    for n,c in dict(L=(255,144,144),D=(206,87,116),p=(206,172,172),g=(206,206,206),ice=(144,255,255)).items(): print(n,'$%04X'%rgb2w(c))
    for c in [(116,144,206),(144,172,255),(144,206,255),(206,255,255),(172,172,172),(255,255,255)]: print(c,'$%04X'%rgb2w(c))
