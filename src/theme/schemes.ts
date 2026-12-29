import {
  contrast,
  ensureContrast,
  hexToHsl,
  hslToHex,
  mix,
  oklch,
  readableOn,
  seenColor,
  separation,
} from "@/utils/color";

import { chartPalette, palette, pieHues, type Colors } from "./tokens";

export type ThemeMode = "light" | "dark";

/** The colours a user picks; everything else is derived from these. */
export type BaseColors = {
  background: string;
  surface: string;
  text: string;
  primary: string;
  accent: string;
  secondary: string;
};

/**
 * Optional chart colours. Unset means automatic: `chart` (bars, lines and the first pie slice)
 * follows the main colour, `chart2`/`chart3` (the next two slices) are chosen to stand apart from it.
 */
export type ChartPicks = { chart?: string; chart2?: string; chart3?: string };
export type ModeColors = BaseColors & ChartPicks;

export type ColorScheme = {
  id: string;
  name: string;
  builtIn: boolean;
  light: ModeColors;
  dark: ModeColors;
};

export type ChartColors = {
  /** The three named pie slices. */
  categorical: readonly string[];
  /** Shades of the chart colour for ordered groups (short → long). */
  ordinal: readonly string[];
  /** Replaces the shades once a second or third slice colour is picked: one colour per group. */
  groups: readonly string[] | null;
};
export type ResolvedTheme = { colors: Colors; charts: ChartColors };

export const BASE_FIELDS: readonly { key: keyof BaseColors; label: string; hint: string }[] = [
  { key: "background", label: "Background", hint: "Behind every screen" },
  { key: "surface", label: "Cards", hint: "Cards, fields and the tab bar" },
  { key: "text", label: "Text", hint: "Titles and body text" },
  { key: "primary", label: "Main colour", hint: "Buttons, links (and charts, unless set below)" },
  { key: "accent", label: "Highlight", hint: "Selections, frames and highlights" },
  { key: "secondary", label: "Secondary", hint: "Category chips" },
];

export const CHART_FIELDS: readonly { key: keyof ChartPicks; label: string; hint: string }[] = [
  { key: "chart", label: "Bars & lines", hint: "Also the first pie slice" },
  { key: "chart2", label: "Second pie slice", hint: "E.g. your second category, or duologies" },
  { key: "chart3", label: "Third pie slice", hint: "E.g. your third category, or trilogies" },
];

export function hasChartPicks(colors: ModeColors): boolean {
  return CHART_FIELDS.some(({ key }) => colors[key] != null);
}

export const DEFAULT_SCHEME_ID = "duck-pond";

export const PRESETS: readonly ColorScheme[] = [
  {
    id: DEFAULT_SCHEME_ID,
    name: "Duck pond",
    builtIn: true,
    light: {
      background: "#FBF6EC",
      surface: "#FFFDF8",
      text: "#2B2622",
      primary: "#E8833A",
      accent: "#F4C542",
      secondary: "#4F7C6B",
    },
    dark: {
      background: "#1E1A17",
      surface: "#2A2521",
      text: "#F3ECE2",
      primary: "#EB9459",
      accent: "#E6BE4F",
      secondary: "#7FA897",
    },
  },
  {
    id: "forest-cabin",
    name: "Forest cabin",
    builtIn: true,
    light: {
      background: "#F3F1E7",
      surface: "#FBFAF4",
      text: "#222A21",
      primary: "#3F7D4E",
      accent: "#D9A441",
      secondary: "#8A5A3B",
    },
    dark: {
      background: "#151B16",
      surface: "#1F2721",
      text: "#E5ECE2",
      primary: "#6FAF7D",
      accent: "#D9A441",
      secondary: "#B08462",
    },
  },
  {
    id: "blueberry",
    name: "Blueberry",
    builtIn: true,
    light: {
      background: "#F2F4FA",
      surface: "#FFFFFF",
      text: "#1E2433",
      primary: "#3B5BDB",
      accent: "#F2B84B",
      secondary: "#7B5EA7",
    },
    dark: {
      background: "#11151F",
      surface: "#1B202D",
      text: "#E4E8F2",
      primary: "#7C95F0",
      accent: "#E8B04A",
      secondary: "#A68CD3",
    },
  },
  {
    id: "rose-garden",
    name: "Rose garden",
    builtIn: true,
    light: {
      background: "#FBF2F2",
      surface: "#FFFAFA",
      text: "#2F2326",
      primary: "#C2566F",
      accent: "#E9A23B",
      secondary: "#4F7F6D",
    },
    dark: {
      background: "#1D1517",
      surface: "#2A1F22",
      text: "#F2E6E8",
      primary: "#E0849A",
      accent: "#E3A04A",
      secondary: "#85B3A1",
    },
  },
  {
    id: "paper-and-ink",
    name: "Paper & ink",
    builtIn: true,
    light: {
      background: "#FFFFFF",
      surface: "#F5F5F5",
      text: "#111111",
      primary: "#111111",
      accent: "#F4C542",
      secondary: "#4A4A4A",
    },
    dark: {
      background: "#000000",
      surface: "#141414",
      text: "#FFFFFF",
      primary: "#FFFFFF",
      accent: "#F4C542",
      secondary: "#C8C8C8",
    },
  },
];

/** Full token set for a scheme in one mode. Duck pond keeps its hand-tuned, validated values. */
export function resolveScheme(scheme: ColorScheme, mode: ThemeMode): ResolvedTheme {
  if (scheme.id === DEFAULT_SCHEME_ID) return { colors: palette[mode], charts: { ...chartPalette[mode], groups: null } };
  return deriveTheme(scheme[mode], mode);
}

/**
 * Fills in the tokens a user doesn't pick, holding the contrast rules the app relies on:
 * muted text ≥ 4.5:1 on background and cards, chart marks ≥ 3:1 on cards, danger text ≥ 4.5:1.
 */
export function deriveTheme(base: ModeColors, mode: ThemeMode): ResolvedTheme {
  const muted = ensureContrast(
    ensureContrast(mix(base.text, base.background, 0.45), base.background, 4.5),
    base.surface,
    4.5,
  );
  // A picked chart colour is used as is (the editor warns when it's hard to see). Otherwise charts use
  // the main colour when it can work as a data colour; a near-grey main colour (e.g. black ink)
  // falls back to the highlight, then the secondary, then Duck pond's orange.
  const chart =
    base.chart ??
    [base.primary, base.accent, base.secondary]
      .map((candidate) => fitChartColor(candidate, base.surface, mode))
      .find((fitted) => fitted != null) ??
    ensureContrast(palette[mode].chart, base.surface, 3);
  const slices = pieColors(chart, base, mode);

  return {
    colors: {
      background: base.background,
      surface: base.surface,
      text: base.text,
      primary: base.primary,
      accent: base.accent,
      secondary: base.secondary,
      muted,
      border: mix(base.surface, base.text, 0.12),
      onPrimary: readableOn(base.primary),
      star: mode === "light" ? "#F4B400" : "#E8B020",
      danger: ensureContrast(mode === "light" ? "#C4453A" : "#E0736A", base.surface, 4.5),
      chart,
    },
    charts: {
      categorical: slices,
      ordinal: ordinalRamp(chart, base.surface, mode),
      groups: base.chart2 || base.chart3 ? groupColors(slices, base.surface) : null,
    },
  };
}

// Same thresholds as the dataviz palette validator (OKLCH).
const CHART_BAND: Record<ThemeMode, [number, number]> = { light: [0.43, 0.77], dark: [0.48, 0.67] };
const CHROMA_FLOOR = 0.1;

/**
 * Moves a colour's lightness (keeping hue/saturation) to the nearest value that works as a chart
 * mark: inside the mode's OKLCH lightness band and ≥ 3:1 against the cards. Null if it can't
 * (e.g. it reads grey at every usable lightness).
 */
export function fitChartColor(color: string, surface: string, mode: ThemeMode): string | null {
  const { h, s, l } = hexToHsl(color);
  const [lo, hi] = CHART_BAND[mode];
  let best: { hex: string; distance: number } | null = null;
  for (let lightness = 4; lightness <= 96; lightness += 1) {
    const hex = hslToHex({ h, s, l: lightness });
    const ok = oklch(hex);
    if (ok.l < lo || ok.l > hi || ok.c < CHROMA_FLOOR || contrast(hex, surface) < 3) continue;
    const distance = Math.abs(lightness - l);
    if (!best || distance < best.distance) best = { hex, distance };
  }
  return best?.hex ?? null;
}

/**
 * The chart colour plus the second and third slice colours. Unpicked ones take the first hues that
 * stay distinct from the others, also when colour-blind; if none do, the most distinct ones.
 */
function pieColors(chart: string, base: ModeColors, mode: ThemeMode): string[] {
  const hues = pieHues.map((hue) => fitChartColor(hue, base.surface, mode) ?? ensureContrast(hue, base.surface, 3));
  const seconds = base.chart2 ? [base.chart2] : hues;
  const thirds = base.chart3 ? [base.chart3] : hues;
  const seen = new Map([chart, ...seconds, ...thirds].map((hex) => [hex, seenColor(hex)]));
  const apart = (a: string, b: string) => separation(seen.get(a)!, seen.get(b)!);

  let best = { colors: [chart, seconds[0], thirds[0]], score: -1 };
  for (const second of seconds) {
    for (const third of thirds) {
      const score = Math.min(1, apart(chart, second), apart(chart, third), apart(second, third));
      if (score > best.score) best = { colors: [chart, second, third], score };
    }
  }
  return best.colors;
}

const GROUP_COUNT = 8; // the most groups an ordered chart has (page count)

/**
 * One colour per ordered group: the three slice colours exactly as they are, then lighter or darker
 * versions of them that differ from every colour before.
 */
function groupColors(slices: readonly string[], surface: string): string[] {
  const colors = [...slices];
  const seen = slices.map(seenColor);
  while (colors.length < GROUP_COUNT) {
    const { h, s, l } = hexToHsl(slices[colors.length % slices.length]);
    const versions = Array.from({ length: 23 }, (_, i) => 6 + i * 4)
      .sort((a, b) => Math.abs(a - l) - Math.abs(b - l))
      .map((lightness) => hslToHex({ h, s, l: lightness }))
      .filter((hex) => contrast(hex, surface) >= 2)
      .map((hex) => {
        const look = seenColor(hex);
        return { hex, look, score: Math.min(...seen.map((other) => separation(look, other))) };
      });
    // The closest version that is clearly different, or else the most different one.
    const next =
      versions.find((v) => v.score >= 0.75) ?? versions.reduce((a, b) => (b.score > a.score ? b : a));
    colors.push(next.hex);
    seen.push(next.look);
  }
  return colors;
}

/** The colour of ordered group `index` out of `count`. */
export function orderedColor({ groups, ordinal }: ChartColors, index: number, count: number): string {
  return groups ? groups[index % groups.length] : ordinalAt(ordinal, index / Math.max(1, count - 1));
}

/**
 * The colour at `position` (0–1) along an ordinal ramp, blending between its steps — so a chart with
 * more groups than steps still gives every group its own shade.
 */
function ordinalAt(ramp: readonly string[], position: number): string {
  const at = Math.min(1, Math.max(0, position)) * (ramp.length - 1);
  const low = Math.floor(at);
  return low >= ramp.length - 1 ? ramp[ramp.length - 1] : mix(ramp[low], ramp[low + 1], at - low);
}

/**
 * Five steps of the chart hue for ordered groups: light→dark on light cards, dim→bright on dark
 * cards. Steps are spaced evenly in OKLCH lightness (what the eye — and the validator — measures;
 * even HSL steps bunch up for yellows), and the step nearest the surface keeps ≥ 2:1.
 */
export function ordinalRamp(chart: string, surface: string, mode: ThemeMode): string[] {
  const { h, s } = hexToHsl(chart);
  const chartL = oklch(chart).l;
  // Every lightness this hue can take, with its perceptual lightness.
  const shades = Array.from({ length: 95 }, (_, i) => {
    const hex = hslToHex({ h, s, l: i + 3 });
    return { hex, l: oklch(hex).l, visible: contrast(hex, surface) >= 2 };
  });
  const usable = shades.filter((shade) => shade.visible);
  const MIN_SPAN = 0.3; // 5 steps × ≥0.06 apart, with margin

  // Near end (closest to the surface) as far out as visibility allows, capped around the chart colour.
  const nearTarget = mode === "light" ? chartL + 0.18 : chartL - 0.18;
  const near = usable.reduce((best, shade) => {
    const fits = mode === "light" ? shade.l <= nearTarget : shade.l >= nearTarget;
    if (!fits) return best;
    return !best || Math.abs(shade.l - nearTarget) < Math.abs(best.l - nearTarget) ? shade : best;
  }, null as (typeof shades)[number] | null) ?? usable[0] ?? shades[0];
  const farL = mode === "light" ? Math.max(0.12, near.l - MIN_SPAN) : Math.min(0.97, near.l + MIN_SPAN);

  return Array.from({ length: 5 }, (_, i) => {
    const target = near.l + ((farL - near.l) * i) / 4;
    return shades.reduce((best, shade) => (Math.abs(shade.l - target) < Math.abs(best.l - target) ? shade : best)).hex;
  });
}
