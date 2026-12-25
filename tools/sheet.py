import sys
from PIL import Image
# kullanım: sheet.py cikti.png y0 y1 dosya1 dosya2 ...
out, y0, y1, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
ims = [Image.open(f).convert('RGB') for f in files]
crops = [im.crop((0, y0, im.width, min(y1, im.height))) for im in ims]
W = sum(c.width for c in crops) + 12 * (len(crops) - 1); H = max(c.height for c in crops)
sheet = Image.new('RGB', (W, H), (40, 40, 40)); x = 0
for c in crops: sheet.paste(c, (x, 0)); x += c.width + 12
sheet.save(out)
print(out, sheet.size)
