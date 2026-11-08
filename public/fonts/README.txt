Fonts embedded in PDFs made by Terraslice

NotoSans-Regular.ttf, NotoSans-Bold.ttf
  Noto Sans (Latin, Greek, Cyrillic), https://github.com/notofonts/latin-greek-cyrillic
NotoSansGeorgian-Regular.ttf, NotoSansGeorgian-Bold.ttf
  Noto Sans Georgian, https://github.com/notofonts/georgian

Licence: SIL Open Font License 1.1 (OFL.txt).

Modified with fontTools (pyftsubset): Noto Sans is limited to Latin, Latin Extended, combining
marks, Greek, Cyrillic, general punctuation, currency, letter-like symbols, arrows and
mathematical operators, and hinting is removed from all four files. Both changes are needed for
PDF subsetting (pdf-lib with fontkit) to keep every glyph: fonts with the long glyph index
("loca" format 1) lose glyphs when subset. tests/unit/plan-sheet.test.ts checks this.
