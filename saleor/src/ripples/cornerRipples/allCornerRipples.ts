import { type CornerRippleEntry } from "./selectActiveCornerRipple";

/**
 * Corner video announcements fixed to the viewport bottom-left.
 * Only one is shown at a time — see CornerRipplesHost / selectActiveCornerRipple.
 *
 * Empty on purpose: the only upstream entry promoted Saleor Pulse with a video
 * and links hosted outside this dashboard.
 */
export const allCornerRipples: CornerRippleEntry[] = [];

if (process.env.NODE_ENV !== "production") {
  (function assertUniqueCornerRippleIds() {
    const ids = allCornerRipples.map(entry => entry.model.ID);
    const uniqueIds = new Set(ids);

    if (ids.length !== uniqueIds.size) {
      throw new Error("Duplicate ripple IDs detected in allCornerRipples");
    }
  })();
}
