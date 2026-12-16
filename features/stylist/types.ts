/** Items the stylist's tools produce for the chat window (never shown to the model as ids). */
export type StylistProductCard = {
  kind: "product";
  slug: string;
  name: string;
  /** Paise, or null while the owner has not priced it. */
  price: number | null;
  mrp: number | null;
  image: { src: string; alt: string } | null;
  inStock: boolean;
  isSample: boolean;
};

/** A proposed cart line. Nothing is added until the customer taps the card's button. */
export type StylistAddCard = {
  kind: "add";
  variantId: string;
  slug: string;
  name: string;
  size: string;
  colour: string;
  quantity: number;
  price: number;
  image: { src: string; alt: string } | null;
  isSample: boolean;
};

export type StylistCard = StylistProductCard | StylistAddCard;

/** Where the customer opened the chat, so "this shirt" or "this collection" can be understood. */
export type StylistPage = { type: "product" | "collection" | "search" | "other"; slug?: string };

export type StylistReply =
  | { ok: true; conversationId: string; reply: string; cards: StylistCard[]; mock: boolean }
  | { ok: false; message: string; fallback: boolean; retry?: boolean };
