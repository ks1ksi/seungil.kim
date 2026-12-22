# Subset Black Han Sans (SIL Open Font License 1.1) to the letters the game draws.
# pip install fonttools brotli; python tools/toon/font.py <latin.woff2> <korean.woff2>
import sys
from fontTools.ttLib import TTFont
from fontTools import subset
latin = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' + 'Seungilm' + '0123456789!×. '
korean = '야경고생선도둑출현별똥냥펀치되찾았다옹비둘기망갔피서울즈한강! '
for path, text, out in ((sys.argv[1], latin, 'src/toon/letters.woff2'), (sys.argv[2], korean, 'static/assets/letters-ko.woff2')):
    font = TTFont(path)
    options = subset.Options(); options.layout_features = ['kern']; options.hinting = False; options.flavor = 'woff2'; options.name_IDs = [0, 14]  # copyright and licence address
    s = subset.Subsetter(options); s.populate(text=text); s.subset(font)
    font.flavor = 'woff2'; font.save(out)
    print(out, len(open(out, 'rb').read()), [c for c in text if ord(c) not in font.getBestCmap()])
