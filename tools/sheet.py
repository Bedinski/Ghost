# Puts test pictures on one sheet: sheet.py <out> <columns> <width of each> names...
import sys
from PIL import Image
out, cols, w, names = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
im = [Image.open(f'art/work/shots/{n}.png').convert('RGB') for n in names]; im = [i.resize((w, round(i.height * w / i.width)), Image.LANCZOS) for i in im]; h = max(i.height for i in im) + 8
S = Image.new('RGB', (cols * (w + 8), -(-len(im) // cols) * h))
for k, i in enumerate(im): S.paste(i, (k % cols * (w + 8), k // cols * h))
S.save(f'art/work/shots/{out}.jpg', quality=92)
