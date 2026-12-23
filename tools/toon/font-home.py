# Subset the two typefaces of the link page (both SIL Open Font License 1.1).
# pip install fonttools brotli
# python tools/toon/font-home.py <bagel-fat-one 400> <gabarito 800> <gabarito 500>
import string, sys
from fontTools.ttLib import TTFont
from fontTools import subset
# Capitals of the links and the name, and every lowercase letter for what Cheese says.
label = 'BGHLIE' + string.ascii_lowercase + ' .!?~'
text = 'SK' + string.ascii_lowercase + string.digits + ' .@/-'
for path, letters, out in zip(sys.argv[1:4], ('Seungil Km', label, text), ('name', 'label', 'text')):
    font = TTFont(path)
    options = subset.Options(); options.layout_features = ['kern', 'liga']; options.hinting = False; options.name_IDs = [0, 14]
    s = subset.Subsetter(options); s.populate(text=letters); s.subset(font)
    font.flavor = 'woff2'; font.save(f'src/home/{out}.woff2')
    print(out, len(open(f'src/home/{out}.woff2', 'rb').read()))
