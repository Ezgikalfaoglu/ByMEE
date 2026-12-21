# Makes the talking-Beemy sprites (mouths m1-m4 and a blink) from mascot-home.png.
# Works at any size of that render: positions are written for the 380 px wide original and scaled.
# Usage: python3 scripts/beemy-talk/make_sprites.py src/features/start-profile/assets/mascot-home.png src/features/start-profile/assets
# Needs: pip install opencv-python-headless cairocffi numpy
import cv2, numpy as np, cairocffi as cairo, sys, json
src=sys.argv[1]; out=sys.argv[2]
im=cv2.imread(src, cv2.IMREAD_UNCHANGED)
H,W=im.shape[:2]
K=W/380.0                      # 1 at the original size
S=lambda v: int(round(v*K))
odd=lambda v: max(1, S(v)//2*2+1)
bgr=im[:,:,:3].copy(); a=im[:,:,3]

# 1. erase the smile: dark thin line pixels in the mouth box
x0,y0,x1,y1=map(S,(176,172,212,191))
reg=bgr[y0:y1,x0:x1].astype(int)
lum=reg.mean(axis=2)
mask=np.zeros((H,W),np.uint8)
m=(lum<lum.mean()-22).astype(np.uint8)*255
mask[y0:y1,x0:x1]=cv2.dilate(m,np.ones((3,3),np.uint8),iterations=max(2,S(2)))
clean=cv2.inpaint(bgr,mask,S(5),cv2.INPAINT_TELEA)

def to_surface(b):
    s=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H)
    buf=np.ndarray((H,s.get_stride()//4,4),np.uint8,buffer=s.get_data())
    buf[:,:W,:3]=b; buf[:,:W,3]=255
    s.mark_dirty(); return s
def from_surface(s):
    buf=np.ndarray((H,s.get_stride()//4,4),np.uint8,buffer=s.get_data())
    return buf[:,:W,:3].copy()

cx,cy=193.5,180.5
def mouth(w,h,kind):
    s=to_surface(clean); c=cairo.Context(s)
    c.scale(K,K); c.translate(cx,cy)     # draw in original units
    if kind=='o':
        c.save(); c.scale(w/2,h/2); c.arc(0,0,1,0,2*np.pi); c.restore()
    else:
        c.move_to(-w/2,-h*0.25)
        c.curve_to(-w*0.2,-h*0.05, w*0.2,-h*0.05, w/2,-h*0.25)
        c.curve_to(w*0.42,h*0.75, -w*0.42,h*0.75, -w/2,-h*0.25)
        c.close_path()
    path=c.copy_path()
    c.set_source_rgb(0x1d/255,0x15/255,0x3f/255); c.fill_preserve()
    if h>=9:  # tongue
        c.save(); c.clip()
        c.set_source_rgb(0xe8/255,0x86/255,0xae/255)
        c.save(); c.translate(0,h*0.55); c.scale(w*0.32,h*0.35); c.arc(0,0,1,0,2*np.pi); c.restore(); c.fill()
        c.restore()
    c.new_path(); c.append_path(path)
    c.set_line_width(1.6); c.set_source_rgba(0x22/255,0x1a/255,0x50/255,0.95); c.set_line_join(cairo.LINE_JOIN_ROUND); c.stroke()
    s.flush(); return from_surface(s)
frames={'m1':mouth(24,7,'d'),'m2':mouth(27,13,'d'),'m3':mouth(29,19,'d'),'m4':mouth(16,16,'o')}

# 2. blink: eyelid over both eyes (fur colour around the eye + fur grain + lash arc)
eyes=[(156,140,37,36),(250,172,37,39)]
lid=bgr.copy()
py0,py1,px0,px1=map(S,(228,290,150,290))
patch=bgr[py0:py1,px0:px1].astype(np.int16); g0=patch-cv2.blur(patch,(odd(11),odd(11))); grain=np.vstack([g0,g0[::-1],g0])
for (ex,ey,rx,ry) in eyes:
    EX,EY=S(ex),S(ey)
    ring=np.zeros((H,W),np.uint8); cv2.ellipse(ring,(EX,EY),(S(rx+12),S(ry+12)),0,0,360,255,-1); cv2.ellipse(ring,(EX,EY),(S(rx+5),S(ry+5)),0,0,360,0,-1)
    ring&=(a>250).astype(np.uint8)*255
    col=np.median(bgr[ring>0],axis=0)
    m=np.zeros((H,W),np.uint8); cv2.ellipse(m,(EX,EY),(S(rx+6),S(ry+6)),0,0,360,255,-1)
    fill=np.zeros_like(bgr,np.int16); fill[:]=col
    yy=np.arange(H)[:,None]; shade=((yy-EY)/(S(ry+4)))*-10
    fill=fill+shade[:,:,None].astype(np.int16)
    ys,xs=S(ey-ry-7),S(ex-rx-7); hh,ww=S(2*ry+15),S(2*rx+15)
    hh=min(hh,grain.shape[0]); ww=min(ww,grain.shape[1])
    fill[ys:ys+hh,xs:xs+ww]+=grain[:hh,:ww]
    fill=np.clip(fill,0,255).astype(np.uint8)
    soft=np.maximum(m,cv2.GaussianBlur(m,(odd(13),odd(13)),0))
    soft=cv2.GaussianBlur(soft,(odd(5),odd(5)),0)[:,:,None]/255.0
    lid=(fill*soft+lid*(1-soft)).astype(np.uint8)
s=to_surface(lid); c=cairo.Context(s); c.scale(K,K)
for (ex,ey,rx,ry) in eyes:
    c.move_to(ex-rx*0.85,ey+2); c.curve_to(ex-rx*0.4,ey+ry*0.45, ex+rx*0.4,ey+ry*0.45, ex+rx*0.85,ey+2)
    c.set_line_width(3.2); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_source_rgb(0x21/255,0x19/255,0x4c/255); c.stroke()
s.flush(); frames['blink']=from_surface(s)

# 3. crop the sprites (opaque inside the body). Boxes stay in original units for TalkingBeemy.
boxes={'mouth':(177,173,211,196),'eyes':(110,96,296,220)}
meta={'W':W,'H':H,'scale':K}
for k,f in frames.items():
    bx=boxes['eyes'] if k=='blink' else boxes['mouth']
    X0,Y0,X1,Y1=map(S,bx)
    cv2.imwrite(f'{out}/beemy-talk-{k}.png',np.dstack([f[Y0:Y1,X0:X1],a[Y0:Y1,X0:X1]]))
    meta[k]=bx
print(json.dumps(meta))
