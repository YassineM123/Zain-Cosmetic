type SubtitleType =
  | "extending_saleor"
  | "product_list"
  | "order_list"
  | "dev_panel"
  | "gift_cards"
  | "staff_members"
  | "extensions";

/**
 * Page subtitles used to be sentences built around links to the external Saleor docs.
 * This dashboard does not link outside itself, so pages get no contextual subtitle.
 */
export const useContextualLink = (_type: SubtitleType): null => null;
