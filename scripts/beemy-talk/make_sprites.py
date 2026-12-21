# Makes the talking-Beemy sprites (mouths m1-m4 and a blink) from mascot-home.png.
# Usage: python3 scripts/beemy-talk/make_sprites.py src/features/start-profile/assets/mascot-home.png src/features/start-profile/assets
# Needs: pip install opencv-python-headless cairocffi numpy
import cv2, numpy as np, cairocffi as cairo, sys, json
src=sys.argv[1]; out=sys.argv[2]
im=cv2.imread(src, cv2.IMREAD_UNCHANGED)  # BGRA 380x333
H,W=im.shape[:2]
bgr=im[:,:,:3].copy(); a=im[:,:,3]
# 1. erase the smile: dark thin line pixels in the mouth box
box=(176,172,212,191)
x0,y0,x1,y1=box
reg=bgr[y0:y1,x0:x1].astype(int)
lum=reg.mean(axis=2)
mask=np.zeros((H,W),np.uint8)
m=(lum<lum.mean()-22).astype(np.uint8)*255
mask[y0:y1,x0:x1]=cv2.dilate(m,np.ones((3,3),np.uint8),iterations=2)
clean=cv2.inpaint(bgr,mask,5,cv2.INPAINT_TELEA)
def to_surface(b):
    rgba=np.dstack([b,a])
    argb=np.zeros((H,W,4),np.uint8); argb[:,:,0]=rgba[:,:,0]; argb[:,:,1]=rgba[:,:,1]; argb[:,:,2]=rgba[:,:,2]; argb[:,:,3]=255
    s=cairo.ImageSurface(cairo.FORMAT_ARGB32,W,H)
    buf=np.ndarray((H,s.get_stride()//4,4),np.uint8,buffer=s.get_data())
    buf[:,:W]=argb
    s.mark_dirty(); return s
def from_surface(s):
    buf=np.ndarray((H,s.get_stride()//4,4),np.uint8,buffer=s.get_data())
    return buf[:,:W,:3].copy()
cx,cy=193.5,180.5
def mouth(w,h,kind):
    s=to_surface(clean); c=cairo.Context(s)
    c.translate(cx,cy)
    if kind=='o':
        c.save(); c.scale(w/2,h/2); c.arc(0,0,1,0,2*np.pi); c.restore()
    else:
        # top edge: gentle smile curve; bottom: deeper curve
        c.move_to(-w/2,-h*0.25)
        c.curve_to(-w*0.2,-h*0.05, w*0.2,-h*0.05, w/2,-h*0.25)
        c.curve_to(w*0.42,h*0.75, -w*0.42,h*0.75, -w/2,-h*0.25)
        c.close_path()
    path=c.copy_path()
    c.set_source_rgb(0x1d/255,0x15/255,0x3f/255); c.fill_preserve()
    # tongue
    if h>=9:
        c.save(); c.clip()
        c.set_source_rgb(0xe8/255,0x86/255,0xae/255)
        c.save(); c.translate(0,h*0.55); c.scale(w*0.32,h*0.35); c.arc(0,0,1,0,2*np.pi); c.restore(); c.fill()
        c.restore()
    c.new_path(); c.append_path(path)
    c.set_line_width(1.6); c.set_source_rgba(0x22/255,0x1a/255,0x50/255,0.95); c.set_line_join(cairo.LINE_JOIN_ROUND); c.stroke()
    s.flush(); return from_surface(s)
frames={'m1':mouth(24,7,'d'),'m2':mouth(27,13,'d'),'m3':mouth(29,19,'d'),'m4':mouth(16,16,'o')}
# blink: eyelid over both eyes (sampled fur colour + lash arc)
eyes=[(156,140,37,36),(250,172,37,39)]
emask=np.zeros((H,W),np.uint8)
for (ex,ey,rx,ry) in eyes: cv2.ellipse(emask,(ex,ey),(rx+3,ry+3),0,0,360,255,-1)
lid=bgr.copy()
patch=bgr[228:290,150:290].astype(np.int16); g0=patch-cv2.blur(patch,(11,11)); grain=np.vstack([g0,g0[::-1]])
for (ex,ey,rx,ry) in eyes:
    ring=np.zeros((H,W),np.uint8); cv2.ellipse(ring,(ex,ey),(rx+12,ry+12),0,0,360,255,-1); cv2.ellipse(ring,(ex,ey),(rx+5,ry+5),0,0,360,0,-1)
    ring&=(a>250).astype(np.uint8)*255
    col=np.median(bgr[ring>0],axis=0)
    m=np.zeros((H,W),np.uint8); cv2.ellipse(m,(ex,ey),(rx+6,ry+6),0,0,360,255,-1)
    fill=np.zeros_like(bgr,np.int16); fill[:]=col
    # soft top-light shading like the body
    yy=np.arange(H)[:,None]; shade=((yy-ey)/ (ry+4))*-10
    fill=fill+shade[:,:,None].astype(np.int16)
    ys,xs=ey-ry-7,ex-rx-7; hh,ww=2*ry+15,2*rx+15
    fill[ys:ys+hh,xs:xs+ww]+=grain[:hh,:ww]
    fill=np.clip(fill,0,255).astype(np.uint8)
    soft=np.maximum(m,cv2.GaussianBlur(m,(13,13),0))[:,:,None]/255.0
    soft=cv2.GaussianBlur((soft*255).astype(np.uint8),(5,5),0)[:,:,None]/255.0
    lid=(fill*soft+lid*(1-soft)).astype(np.uint8)
s=to_surface(lid); c=cairo.Context(s)
for (ex,ey,rx,ry) in eyes:
    c.move_to(ex-rx*0.85,ey+2); c.curve_to(ex-rx*0.4,ey+ry*0.45, ex+rx*0.4,ey+ry*0.45, ex+rx*0.85,ey+2)
    c.set_line_width(3.2); c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_source_rgb(0x21/255,0x19/255,0x4c/255); c.stroke()
s.flush(); frames['blink']=from_surface(s)
# crop sprites (opaque within the body) + record boxes
boxes={'mouth':(177,173,211,196),'eyes':(110,96,296,220)}
meta={'W':W,'H':H}
for k,f in frames.items():
    bx=boxes['eyes'] if k=='blink' else boxes['mouth']
    x0,y0,x1,y1=bx
    sp=np.dstack([f[y0:y1,x0:x1],a[y0:y1,x0:x1]])
    cv2.imwrite(f'{out}/beemy-talk-{k}.png',sp)
    meta[k]=bx
print(json.dumps(meta))
