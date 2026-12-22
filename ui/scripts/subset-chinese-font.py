"""Rebuild public/fonts/noto-sans-sc-ui.woff2, the Simplified Chinese font of the interface.

The file is Noto Sans SC (variable weight, SIL Open Font License) cut down to the CJK characters the interface
shows: every value in src/locales/zh-CN.json, Chinese written in the code (the 简体中文 language name), and the
CJK punctuation and full-width forms. index.css uses it only for those blocks (unicode-range), so other text
stays in Inter. Run it whenever Chinese translations add characters: one missing from the file is drawn in a
system font instead, in a different typeface from its neighbours.

    python subset-chinese-font.py NotoSansSC[wght].ttf [output.woff2]

The source font is ofl/notosanssc/NotoSansSC[wght].ttf in github.com/google/fonts. Needs fontTools and brotli,
which the API image has: see "Fonts" in ui/README.md for the command.
"""
import json
import pathlib
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

UI = pathlib.Path(__file__).resolve().parent.parent
# The unicode-range of the Noto Sans SC @font-face in src/index.css.
BLOCKS = ((0x3000, 0x303F), (0x3400, 0x4DBF), (0x4E00, 0x9FFF), (0xFF00, 0xFFEF))


def chinese(text):
    return {ord(c) for c in text if any(low <= ord(c) <= high for low, high in BLOCKS)}


def main(source, output=UI / 'public' / 'fonts' / 'noto-sans-sc-ui.woff2'):
    translations = chinese(''.join(json.loads((UI / 'src' / 'locales' / 'zh-CN.json').read_text('utf-8')).values()))
    code = set()
    for path in (UI / 'src').rglob('*'):
        if path.suffix in {'.js', '.jsx'}:
            code |= chinese(path.read_text('utf-8'))
    needed = translations | code
    punctuation = set(range(0x3000, 0x3040)) | set(range(0xFF01, 0xFF5F))

    font = TTFont(source)
    if 'fvar' not in font or [axis.axisTag for axis in font['fvar'].axes] != ['wght']:
        sys.exit(f'{source} is not the variable-weight Noto Sans SC.')
    absent = sorted(needed - set(font.getBestCmap()))
    if absent:
        sys.exit('Not in the source font: ' + ''.join(map(chr, absent)))

    options = subset.Options()
    options.flavor = 'woff2'
    options.name_IDs = ['*']  # Keeps the copyright and licence records.
    options.name_languages = ['*']
    options.notdef_outline = True
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=sorted(needed | punctuation))
    subsetter.subset(font)
    font.flavor = 'woff2'
    font.save(output)

    made = TTFont(output)
    missing = sorted(needed - set(made.getBestCmap()))
    if missing:
        sys.exit('Still missing: ' + ''.join(map(chr, missing)))
    print(f'{output}: {len(made.getBestCmap())} characters ({len(translations)} from translations, '
          f'{len(code - translations)} more from the code), {pathlib.Path(output).stat().st_size:,} bytes.')


if __name__ == '__main__':
    if len(sys.argv) not in (2, 3):
        sys.exit(__doc__)
    main(*sys.argv[1:])
