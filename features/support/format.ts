import type { Database } from "@/types/database";

export type TicketStatus = Database["public"]["Enums"]["ticket_status"];
export type TicketCategory = "order" | "payment" | "delivery" | "return" | "exchange" | "cancellation" | "refund" | "product" | "other";

export const TICKET_CATEGORIES: readonly { value: TicketCategory; label: string }[] = [
  { value: "order", label: "An order" },
  { value: "delivery", label: "Delivery or tracking" },
  { value: "payment", label: "Payment" },
  { value: "return", label: "Return" },
  { value: "exchange", label: "Exchange or size swap" },
  { value: "cancellation", label: "Cancelling an order" },
  { value: "refund", label: "Refund" },
  { value: "product", label: "A product or sizing" },
  { value: "other", label: "Something else" },
];
export const CATEGORY_LABEL = Object.fromEntries(TICKET_CATEGORIES.map((c) => [c.value, c.label])) as Record<TicketCategory, string>;

/** As customers see it. */
export const TICKET_STATUS_LABEL: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  pending_customer: "Waiting for your reply",
  resolved: "Resolved",
  closed: "Closed",
};

/** As staff see it. */
export const TICKET_STATUS_STAFF_LABEL: Record<TicketStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  pending_customer: "Waiting on customer",
  resolved: "Resolved",
  closed: "Closed",
};

export const TICKET_STATUSES = Object.keys(TICKET_STATUS_STAFF_LABEL) as TicketStatus[];
export const TICKET_NUMBER = /^TK-\d{6,9}$/;
