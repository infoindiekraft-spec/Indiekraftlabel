import type { ShipmentStatus } from "./types";

/**
 * Maps a Shiprocket shipment status label (the webhook's `shipment_status`, a scan's
 * `sr-status-label`, or tracking's `current_status`) to our status. Shiprocket's numeric status
 * ids are not in the published spec we could read, so this goes by label, matching the most
 * specific wording first. Returns null for labels with no clear match (for example "Delayed" or
 * "Misrouted"): the caller then keeps the status it already has.
 */
const RULES: [RegExp, ShipmentStatus][] = [
  [/\bRTO\b.*\bDELIVERED\b/, "rto_delivered"],
  [/\bRTO\b|\bRETURN(ED)? TO ORIGIN\b/, "rto_initiated"],
  [/\bCANCEL+ED\b|\bCANCELLATION\b/, "cancelled"],
  [/\bUNDELIVERED\b|\bDELIVERY FAILED\b|\bNOT DELIVERED\b|\bNDR\b/, "failed_delivery"],
  [/\bOUT FOR DELIVERY\b/, "out_for_delivery"],
  [/\bDELIVERED\b/, "delivered"],
  [/\bPICKED UP\b|\bSHIPPED\b|\bIN TRANSIT\b|\bREACHED\b.*\bHUB\b|\bARRIVED\b|\bDISPATCHED\b/, "in_transit"],
  [/\bPICKUP (SCHEDULED|GENERATED|QUEUED|BOOKED)\b|\bOUT FOR PICKUP\b|\bMANIFEST GENERATED\b/, "pickup_scheduled"],
  [/\bAWB ASSIGNED\b|\bLABEL GENERATED\b|\bINVOICED\b|\bNEW\b/, "created"],
];

export function shiprocketStatus(label: string | null | undefined): ShipmentStatus | null {
  if (!label) return null;
  const text = label.toUpperCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!text || text === "NA") return null;
  // "Picked Up" is its own state; check it before the broader in-transit rule.
  if (/^PICKED UP$|^SHIPMENT PICKED UP$/.test(text)) return "picked_up";
  for (const [pattern, status] of RULES) if (pattern.test(text)) return status;
  return null;
}
