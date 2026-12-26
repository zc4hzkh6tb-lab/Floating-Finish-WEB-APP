/** Schwarze oder weiße Schrift, je nachdem, was auf der Hintergrundfarbe besser lesbar ist. */
export function textOn(hex: string): string {
  const n = parseInt(hex.replace("#", ""), 16);
  if (!Number.isFinite(n)) return "#fff";
  const lin = [n >> 16, (n >> 8) & 255, n & 255].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  return lum > 0.3 ? "#000" : "#fff";
}
