# Pack the rendered sheets as lossless WebP with 256 colours each.
# Flat ink art is smaller this way than with photographic compression, and it
# has none of the smudges. Usage: python3 tools/toon/pack.py [name ...]
# Needs: pip install pillow imagequant
import sys
from pathlib import Path

import imagequant
from PIL import Image

raw = Path(__file__).parent / 'raw'
for file in sorted(raw.glob('*.png')):
    if len(sys.argv) > 1 and file.stem not in sys.argv[1:]:
        continue
    picture = Image.open(file).convert('RGBA')
    flat = imagequant.quantize_pil_image(picture, dithering_level=0, max_colors=256)
    out = Path('static/assets') / (file.stem + '.webp')
    flat.convert('RGBA').save(out, 'WEBP', lossless=True, quality=100, method=6)
    print(out.name, out.stat().st_size, 'bytes')

# The icons and the card from brand.mjs stay PNG, which every preview can read.
if len(sys.argv) < 2 or 'icons' in sys.argv:
    for name in ['rooftops', 'cheese', 'cheese-touch', 'cheese-192', 'cheese-512', 'cheese-maskable']:
        file = Path('static/assets') / (name + '.png')
        picture = Image.open(file)
        if picture.mode == 'P':
            continue
        before = file.stat().st_size
        flat = imagequant.quantize_pil_image(picture.convert('RGBA'), dithering_level=0, max_colors=256)
        flat.save(file, optimize=True)
        print(file.name, before, '->', file.stat().st_size, 'bytes')
