/** A stable, colourful placeholder for a project without a cover image: the same project always gets the same gradient. */
const PALETTES: [string, string][] = [
  ["#5d79ff", "#ed0077"],
  ["#1d1d1f", "#5d79ff"],
  ["#ed556a", "#ffb35c"],
  ["#2a2f6b", "#ed0077"],
  ["#0e8a7d", "#5d79ff"],
  ["#6a3df0", "#ed556a"],
];

export function coverGradient(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const [a, b] = PALETTES[h % PALETTES.length];
  return `linear-gradient(135deg, ${a}, ${b})`;
}

export function initials(title: string): string {
  return title
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
