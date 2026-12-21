# Talking-Beemy sprites for the smooth v5.5 render (22 Dec): four mouths and a blink, cut from
# mascot-home.png (1520x1332, the app frame at 4x the old 380x333 units).
# Usage: python3 scripts/beemy-talk/make_sprites_v2.py src/features/start-profile/assets/mascot-home.png src/features/start-profile/assets
# Prints the boxes in 380x333 units for TalkingBeemy.tsx (MOUTH_BOX, EYES_BOX).
# Needs: pip install opencv-python-headless cairocffi numpy pillow
import sys, json
import numpy as np, cv2, cairocffi as cairo
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
im = np.array(Image.open(src).convert('RGBA'))
H, W = im.shape[:2]
K = W / 380.0
rgb = im[..., :3].astype(np.float32)

# Face geometry in this render (pixels of the 1520 frame, found by eye on a grid).
SMILE = (720, 713, 832, 758)                       # the smile line
EYES = [(625, 568, 154, 164), (994, 688, 146, 160)]  # centre x, centre y, half width, half height (with the dark rim)

def fill(img, mask, rounds=150):
    """Smooth fill of the masked area from its surroundings (the skin is soft, so this looks right).
    Coarse first (an 1/8 size copy settles fast), then refined at full size."""
    m = mask.astype(bool)
    f = img.copy()
    sw, sh = W // 8, H // 8
    small = cv2.resize(img, (sw, sh), interpolation=cv2.INTER_AREA)
    ms = cv2.resize(mask.astype(np.uint8), (sw, sh), interpolation=cv2.INTER_NEAREST).astype(bool)
    ms = cv2.dilate(ms.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
    near = cv2.dilate(mask.astype(np.uint8), np.ones((61, 61), np.uint8)).astype(bool) & ~m
    small[ms] = img[near].mean(axis=0)
    for i in range(400):
        b = cv2.blur(small, (3, 3)); small[ms] = b[ms]
    up = cv2.resize(small, (W, H), interpolation=cv2.INTER_CUBIC)
    f[m] = up[m]
    for i in range(rounds):
        b = cv2.blur(f, (7, 7)); f[m] = b[m]
    return f

def surface(arr):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, W, H)
    buf = np.ndarray((H, s.get_stride() // 4, 4), np.uint8, buffer=s.get_data())
    buf[:, :W, 2::-1] = arr[..., :3]  # RGB -> BGRA
    buf[:, :W, 3] = 255
    s.mark_dirty(); return s
def back(s):
    buf = np.ndarray((H, s.get_stride() // 4, 4), np.uint8, buffer=s.get_data())
    return buf[:, :W, 2::-1].copy()

# 1. no smile
mm = np.zeros((H, W), np.uint8)
x0, y0, x1, y1 = SMILE
reg = rgb[y0 - 6:y1 + 6, x0 - 6:x1 + 6].mean(axis=2)
mm[y0 - 6:y1 + 6, x0 - 6:x1 + 6] = (reg < reg.mean() - 25).astype(np.uint8)
mm = cv2.dilate(mm, np.ones((5, 5), np.uint8), iterations=3)
clean = fill(rgb, mm).clip(0, 255).astype(np.uint8)

S = x1 - x0
cx, cy = (x0 + x1) / 2, y0 + (y1 - y0) * 0.45
def mouth(w, h, kind):
    s = surface(clean); c = cairo.Context(s); c.translate(cx, cy)
    if kind == 'o':
        c.save(); c.scale(w / 2, h / 2); c.arc(0, h * 0.0, 1, 0, 2 * np.pi); c.restore()
    else:
        c.move_to(-w / 2, -h * 0.2)
        c.curve_to(-w * 0.2, -h * 0.02, w * 0.2, -h * 0.02, w / 2, -h * 0.2)
        c.curve_to(w * 0.44, h * 0.8, -w * 0.44, h * 0.8, -w / 2, -h * 0.2)
        c.close_path()
    path = c.copy_path()
    c.set_source_rgb(0x24 / 255, 0x17 / 255, 0x4a / 255); c.fill_preserve()
    if h >= S * 0.4:  # tongue
        c.save(); c.clip(); c.set_source_rgb(0xec / 255, 0x8f / 255, 0xb6 / 255)
        c.save(); c.translate(0, h * 0.6); c.scale(w * 0.3, h * 0.34); c.arc(0, 0, 1, 0, 2 * np.pi); c.restore(); c.fill(); c.restore()
    c.new_path(); c.append_path(path)
    c.set_line_width(S * 0.05); c.set_line_join(cairo.LINE_JOIN_ROUND)
    c.set_source_rgba(0x1c / 255, 0x12 / 255, 0x3a / 255, 0.9); c.stroke()
    s.flush(); return back(s)
frames = {'m1': mouth(S * 0.84, S * 0.3, 'd'), 'm2': mouth(S * 0.92, S * 0.52, 'd'), 'm3': mouth(S * 0.96, S * 0.74, 'd'), 'm4': mouth(S * 0.56, S * 0.58, 'o')}
MB = (int(cx - S * 0.62), int(cy - S * 0.36), int(cx + S * 0.62), int(cy + S * 0.78))

# 2. blink: eyes filled with skin, a soft closed-eye curve where each eye was
em = np.zeros((H, W), np.uint8)
for ex, ey, rx, ry in EYES:
    cv2.ellipse(em, (ex, ey), (rx + 14, ry + 14), 0, 0, 360, 1, -1)
lid = fill(rgb, em).clip(0, 255).astype(np.uint8)
s = surface(lid); c = cairo.Context(s)
for ex, ey, rx, ry in EYES:
    c.save(); c.translate(ex, ey + ry * 0.15)
    c.move_to(-rx * 0.62, -ry * 0.02)
    c.curve_to(-rx * 0.3, ry * 0.34, rx * 0.3, ry * 0.34, rx * 0.62, -ry * 0.02)
    c.set_line_width(rx * 0.085); c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.set_source_rgba(0x1c / 255, 0x12 / 255, 0x3a / 255, 0.95); c.stroke(); c.restore()
s.flush(); blink = back(s)
EB = (min(e[0] - e[2] - 20 for e in EYES), min(e[1] - e[3] - 20 for e in EYES), max(e[0] + e[2] + 20 for e in EYES), max(e[1] + e[3] + 20 for e in EYES))

def save(arr, box, name):
    x0, y0, x1, y1 = box
    piece = np.dstack([arr[y0:y1, x0:x1], im[y0:y1, x0:x1, 3]])
    Image.fromarray(piece, 'RGBA').save(f'{out}/{name}.png')
for k, f in frames.items(): save(f, MB, f'beemy-talk-{k}')
save(blink, EB, 'beemy-talk-blink')
u = lambda b: [round(v / K, 1) for v in b]
print(json.dumps({'MOUTH_BOX': u(MB), 'EYES_BOX': u(EB), 'FACE': [round((EYES[0][0] + EYES[1][0]) / 2 / W, 3), round((EYES[0][1] + EYES[1][1]) / 2 / H, 3)]}))
