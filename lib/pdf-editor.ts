import type { Mask, Masks } from "./pdf-mask";

export type Zoom = "page" | "width" | number;
export type Size = { width: number; height: number };

export function pageLayout(page: Size, viewport: Size, zoom: Zoom) {
  const padding = viewport.width < 640 || viewport.height < 450 ? 12 : 24;
  const availableWidth = Math.max(1, viewport.width - 2 * padding);
  const availableHeight = Math.max(1, viewport.height - 2 * padding);
  const widthScale = availableWidth / page.width;
  const scale =
    zoom === "page"
      ? Math.min(widthScale, availableHeight / page.height)
      : zoom === "width"
        ? widthScale
        : zoom / 75;
  return {
    width: Math.floor(page.width * scale),
    height: Math.floor(page.height * scale),
    percent: scale * 75,
    padding,
  };
}

type Edit = { page: number; mask: Mask };
export type EditorState = {
  page: number;
  masks: Masks;
  past: Edit[];
  future: Edit[];
};
type Action = { type: "navigate"; page: number } | { type: "add"; mask: Mask } | { type: "undo" | "redo" };

export const initialEditor: EditorState = { page: 1, masks: {}, past: [], future: [] };

export function editorReducer(state: EditorState, action: Action): EditorState {
  if (action.type === "navigate") return { ...state, page: action.page };
  const { masks, past, future } = state;
  const edit =
    action.type === "add"
      ? { page: state.page, mask: action.mask }
      : action.type === "undo"
        ? past.at(-1)
        : future.at(-1);
  if (!edit) return state;
  const { page, mask } = edit;
  const areas = masks[page] ?? [];
  return action.type === "undo"
    ? {
        page,
        masks: { ...masks, [page]: areas.slice(0, -1) },
        past: past.slice(0, -1),
        future: [...future, edit],
      }
    : {
        page,
        masks: { ...masks, [page]: [...areas, mask] },
        past: [...past, edit],
        future: action.type === "redo" ? future.slice(0, -1) : [],
      };
}
