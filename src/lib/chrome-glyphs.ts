/**
 * The Chinese glyphs that the nav and footer show on every page, by font family.
 * Base.astro asks Google Fonts for each family once more with `text=` set to these glyphs, after
 * the full CJK stylesheet. Such a request returns one small WOFF2 face with a unicode-range of
 * exactly these glyphs, so it takes over those characters and the page no longer downloads a
 * ~100 KB slice of the full family for each of them. Everything else still comes from the full
 * family, so a glyph missing here is only a missed saving, never a missing character.
 * `axes` must be the same string the full request in Base.astro uses for that family.
 */
export const CHROME_SUBSETS = [
  { family: 'Chiron+Sung+HK', axes: 'wght@400..700', glyphs: '叉燒地圖' },
  { family: 'Noto+Sans+HK', axes: 'wght@400..500', glyphs: '粵語' },
  { family: 'Noto+Sans+SC', axes: 'wght@400..500', glyphs: '简体中文' },
] as const;
