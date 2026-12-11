import numpy as np
SX_T,SY_T=96/118.14,76/94.44
SCX,SCY=82.05,64.93
# ref(rotated ccw) -> source registration
SXR,OXR=0.1625,23.5
SYR,OYR=0.129,24.5
def creg_y(u): return 48+(SYR*np.asarray(u,float)+OYR-SCY)*SY_T
def ureg_y(c): return (SCY+(np.asarray(c,float)-48)/SY_T-OYR)/SYR
def cx_of_refx(x):  # continuous coords
    return 64+(SXR*np.asarray(x,float)+OXR-SCX)*SX_T
def refx_of_cx(cx):
    return (SCX+(np.asarray(cx,float)-64)/SX_T-OXR)/SXR
KNOTS_U=[305.,309.,325.,329.]
KNOTS_C=[45.,47.,49.,51.]
def smooth(t): return t*t*(3-2*t)
def cmap(u,u_top,u_bot):
    """canvas y (continuous) as function of ref row edge u; registered outside [u_top,u_bot]"""
    u=np.asarray(u,float); c=creg_y(u).copy()
    # inside band: piecewise linear through knots
    inside=(u>=305)&(u<=329)
    c[inside]=np.interp(u[inside],KNOTS_U,KNOTS_C)
    # top transition u_top..305 : c from creg(u_top) to 45
    t=(u>=u_top)&(u<305)
    if t.any():
        s=(u[t]-u_top)/(305-u_top)
        c[t]=creg_y(u[t])+(45-creg_y(305.))*smooth(s)
    b=(u>329)&(u<=u_bot)
    if b.any():
        s=(u_bot-u[b])/(u_bot-329)
        c[b]=creg_y(u[b])+(51-creg_y(329.))*smooth(s)
    return c
