/** Items the Help assistant's tools produce for the chat window. */
export type HelpOrderCard = {
  kind: "order";
  orderNumber: string;
  status: string;
  placedAt: string;
  total: number;
  /** The customer's own order page, when they are signed in as its owner. */
  href: string | null;
  trackingUrl: string | null;
  testMock: boolean;
};
export type HelpTicketCard = { kind: "ticket"; ticketNumber: string; category: string; href: string | null };
export type HelpContactCard = { kind: "contact"; email: string | null; whatsapp: string | null };
export type HelpCard = HelpOrderCard | HelpTicketCard | HelpContactCard;

export type HelpReply =
  | { ok: true; conversationId: string; reply: string; cards: HelpCard[]; mock: boolean }
  | { ok: false; message: string; fallback: boolean; retry?: boolean };
