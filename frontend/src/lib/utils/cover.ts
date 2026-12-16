/** Stable cinematic tones for productions that have not uploaded a cover yet. */
const PALETTES: [string, string][] = [
  ["#3e554a", "#879b78"],
  ["#35464d", "#798f93"],
  ["#8a6f55", "#bfa88a"],
  ["#585a49", "#969c78"],
  ["#4e5369", "#9294a6"],
  ["#76645e", "#ad9890"],
];
export function coverGradient(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const [a, b] = PALETTES[h % PALETTES.length];
  return `linear-gradient(145deg, ${a}, ${b})`;
}
export function initials(title: string): string {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
