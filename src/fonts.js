// Which lettering the toy uses. Default 'script' (a script title over serif text), the
// one Stella picked; ?font=classic is her other favourite, 'hand' the original, and the
// choice is remembered. The page's CSS follows
// <html data-font>, and everything drawn on canvases asks here for its font.

export const FONT_SETS = {
  hand: {
    label: 'handwritten (now)', hand: "Caveat, 'Bradley Hand', cursive", handW: 600, handS: 1,
    brush: 'Sacramento, cursive', brushW: 400, brushSt: 'normal', brushS: 1, type: "'Special Elite', 'Courier New', monospace",
    load: ['600 40px Caveat', '700 40px Caveat', '400 40px Sacramento', '400 20px "Special Elite"'],
  },
  serif: {
    label: 'editorial serif', hand: "'Instrument Serif', Georgia, serif", handW: 400, handS: 0.92,
    brush: "'Instrument Serif', Georgia, serif", brushW: 400, brushSt: 'italic', brushS: 0.82, type: "'Instrument Serif', Georgia, serif",
    load: ['400 40px "Instrument Serif"', 'italic 400 40px "Instrument Serif"'],
  },
  classic: {
    label: 'classic italic', hand: "'Cormorant Garamond', Georgia, serif", handW: 600, handS: 0.96,
    brush: "'Cormorant Garamond', Georgia, serif", brushW: 500, brushSt: 'italic', brushS: 0.86, type: "'Cormorant Garamond', Georgia, serif",
    load: ['600 40px "Cormorant Garamond"', 'italic 500 40px "Cormorant Garamond"'],
  },
  script: {
    label: 'script + serif', hand: "'Instrument Serif', Georgia, serif", handW: 400, handS: 0.92,
    brush: "'Great Vibes', cursive", brushW: 400, brushSt: 'normal', brushS: 0.9, type: "'Instrument Serif', Georgia, serif",
    load: ['400 40px "Instrument Serif"', '400 40px "Great Vibes"'],
  },
};

const params = new URLSearchParams(location.search);
let stored = null;
try { stored = localStorage.getItem('uw-font'); } catch {}
const pick = params.get('font') ?? stored;
export const FONT_ID = FONT_SETS[pick] ? pick : 'script'; // Stella picked D (or C) on 2026-12-17
if (params.get('font') && FONT_SETS[pick]) try { localStorage.setItem('uw-font', pick); } catch {}
const S = FONT_SETS[FONT_ID];
document.documentElement.dataset.font = FONT_ID;

export const F = {
  // handwriting-ish text (labels, the tag, the sticker); w only matters for the handwritten set
  hand: (px, w = 600) => `${FONT_ID === 'hand' ? w : S.handW} ${px * S.handS}px ${S.hand}`,
  // the big lettering ("ta-da!", the countdown, the card line)
  brush: (px) => `${S.brushSt} ${S.brushW} ${px * S.brushS}px ${S.brush}`,
  type: (px) => `400 ${px}px ${S.type}`,
  load: () => S.load,
};
