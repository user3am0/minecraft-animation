# CTA overlay (transparent PNG, 1080x1920) drawn in code.
from PIL import Image, ImageDraw, ImageFont
W, H = 1080, 1920
im = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
B = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
f1, f2, f3 = ImageFont.truetype(B, 84), ImageFont.truetype(B, 64), ImageFont.truetype(B, 44)
def ctext(y, s, f, stroke=8):
    w = d.textlength(s, font=f); d.text(((W - w) / 2, y), s, font=f, fill='white', stroke_width=stroke, stroke_fill='black')
ctext(380, 'Would you let', f1); ctext(480, 'him in?', f1)
def pill(x, y, w, h, col, label, icon):
    d.rounded_rectangle([x, y + 10, x + w, y + h + 10], radius=h // 2, fill='black')
    d.rounded_rectangle([x, y, x + w, y + h], radius=h // 2, fill=col, outline='black', width=7)
    if icon == 'heart':
        cx, cy, r = x + 70, y + h // 2, 20
        d.ellipse([cx - 2 * r, cy - r - 6, cx, cy + r - 6], fill='white'); d.ellipse([cx, cy - r - 6, cx + 2 * r, cy + r - 6], fill='white')
        d.polygon([(cx - 2 * r + 1, cy - 2), (cx + 2 * r - 1, cy - 2), (cx, cy + 2 * r + 2)], fill='white')
    else:
        cx, cy = x + 70, y + h // 2
        d.line([cx - 22, cy - 22, cx + 22, cy + 22], fill='white', width=12); d.line([cx - 22, cy + 22, cx + 22, cy - 22], fill='white', width=12)
    d.text((x + 120, y + (h - 64) / 2 - 4), label, font=f2, fill='white', stroke_width=4, stroke_fill='black')
pill(170, 640, 330, 120, (255, 92, 138), 'YES', 'heart'); pill(580, 640, 330, 120, (91, 95, 107), 'NO', 'x')
ctext(820, 'Tell me in the comments', f3, 5)
im.save('cta.png')
