import type { ScreenplayDoc } from "./model";
import { layoutDocument, type PlacedBlock } from "./page-layout";
export { LINES_PER_PAGE, MEASURE } from "./geometry";
export { wrapLines } from "./wrapping";
export type { PlacedBlock };
export type Pagination = {
  blocks: PlacedBlock[];
  pages: number;
  runtimeMinutes: number;
};
export function paginate(doc: ScreenplayDoc): Pagination {
  const result = layoutDocument(doc);
  return {
    blocks: result.blocks,
    pages: result.pages.length,
    runtimeMinutes: result.runtimeMinutes,
  };
}
