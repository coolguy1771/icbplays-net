// Vite port of the Next.js font loader. Fonts are self-hosted from
// @fontsource, so the CSP can keep font-src to 'self'. The --eva-* variables
// are set in src/index.css.
import "@fontsource/barlow-condensed/latin-500.css";
import "@fontsource/barlow-condensed/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "@fontsource/league-gothic/latin-400.css";
import "@fontsource/share-tech-mono/latin-400.css";
import "@fontsource/newsreader/latin-600.css";
import "@fontsource/newsreader/latin-700.css";
// Full 800 weight: includes the Japanese unicode-range slices. The browser
// only downloads the slices for glyphs actually on the page.
import "@fontsource/shippori-mincho-b1/800.css";

export const evaFontVariables = "";
