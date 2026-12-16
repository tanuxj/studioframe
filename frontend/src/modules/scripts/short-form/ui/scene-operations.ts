import { newBeatId, type Beat } from "@/modules/scripts/short-form/model";
export const MAX_SCENES = 200;
export function duplicateScene(beats: Beat[], id: string) {
  const index = beats.findIndex((b) => b.id === id);
  if (index < 0 || beats.length >= MAX_SCENES) return null;
  const copy = { ...beats[index], id: newBeatId() };
  const next = beats.slice();
  next.splice(index + 1, 0, copy);
  return { beats: next, id: copy.id };
}
export function reorderScene(
  beats: Beat[],
  id: string,
  beforeId: string,
): Beat[] {
  if (
    id === beforeId ||
    !beats.some((b) => b.id === id) ||
    !beats.some((b) => b.id === beforeId)
  )
    return beats;
  const moving = beats.find((b) => b.id === id)!;
  const next = beats.filter((b) => b.id !== id);
  next.splice(
    next.findIndex((b) => b.id === beforeId),
    0,
    moving,
  );
  return next;
}
