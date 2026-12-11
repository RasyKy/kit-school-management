// WCAG contrast helpers for the design-token test. Pure maths, no dependencies.
// Colours in globals.css are oklch(); browsers composite alpha in gamma-encoded sRGB, so we do too.

export type Rgb = [number, number, number]; // sRGB, each 0..1 (gamma encoded)

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

function encode(linear: number): number {
  const v = clamp01(linear);
  return v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
}

function decode(srgb: number): number {
  return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

/** oklch(L C h) to gamma-encoded sRGB, clipped to the gamut. L is 0..1, h in degrees. */
export function oklchToRgb(l: number, c: number, hDeg: number): Rgb {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = Math.pow(l + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m_ = Math.pow(l - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s_ = Math.pow(l - 0.0894841775 * a - 1.291485548 * b, 3);
  return [
    encode(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
    encode(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
    encode(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
  ];
}

export type Color = { rgb: Rgb; alpha: number };

/** Parses "oklch(0.46 0.15 258)" or "oklch(1 0 0 / 10%)". */
export function parseOklch(value: string): Color {
  const m = value
    .trim()
    .match(/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+)(%?))?\s*\)$/);
  if (!m) throw new Error(`Not an oklch() colour: ${value}`);
  const alpha = m[4] === undefined ? 1 : m[5] === '%' ? Number(m[4]) / 100 : Number(m[4]);
  return { rgb: oklchToRgb(Number(m[1]), Number(m[2]), Number(m[3])), alpha };
}

/** `top` drawn over `bottom` (opaque), like the browser does. */
export function composite(top: Color, bottom: Color): Color {
  const rgb = top.rgb.map((c, i) => c * top.alpha + bottom.rgb[i]! * (1 - top.alpha)) as Rgb;
  return { rgb, alpha: 1 };
}

/** A colour at a given opacity, for Tailwind's bg-x/10 style tints. */
export function withAlpha(color: Color, alpha: number): Color {
  return { rgb: color.rgb, alpha };
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(decode) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 to 21. Both colours must be opaque. */
export function contrast(a: Color, b: Color): number {
  const la = luminance(a.rgb);
  const lb = luminance(b.rgb);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}
