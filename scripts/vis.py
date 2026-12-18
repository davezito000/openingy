"""Visual fingerprint of a card's artwork – the same as artDesc() in app.js (raw 16×12 RGB of the art box)."""
import io
from PIL import Image

def art_raw(data):
    im = Image.open(io.BytesIO(data)).convert('RGB')
    W, H = im.size
    box = (W * 0.08, H * 0.1, W * 0.92, H * 0.55)
    a = im.resize((48, 36), Image.BILINEAR, box=box, reducing_gap=None)
    s = a.resize((16, 12), Image.BILINEAR)
    return list(s.getdata())  # 192 (r,g,b)

def small8(raw16):
    """2×2 average of the 16×12 raw picture -> 8×6×3, z-normalised, as int8 (×40)."""
    v = []
    for y in range(6):
        for x in range(8):
            px = [raw16[(2 * y + dy) * 16 + 2 * x + dx] for dy in (0, 1) for dx in (0, 1)]
            v += [sum(p[k] for p in px) / 4 for k in range(3)]
    m = sum(v) / len(v); sd = (sum((x - m) ** 2 for x in v) / len(v)) ** 0.5 or 1
    return bytes((max(-127, min(127, round((x - m) / sd * 40))) & 0xff) for x in v)
