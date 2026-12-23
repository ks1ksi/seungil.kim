# Shrink the picture that travels inside cheese-rush.js (see bake.mjs inline).
# pip install pillow; python tools/toon/first.py
from PIL import Image
for name, size, quality in (('first', (176, 136), 58),):
    path = f'src/toon/cheese-{name}.webp'
    image = Image.open(f'/tmp/cheese-{name}.png').convert('RGBA').resize(size, Image.LANCZOS)
    image.save(path, quality=quality, alpha_quality=40, method=6)
    print(name, len(open(path, 'rb').read()))
