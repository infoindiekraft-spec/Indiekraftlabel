import { isoDate, isoDateTime } from "@/services/shipping/shiprocket";
import { shiprocketStatus } from "@/services/shipping/shiprocket-status";
import type { Tracking, TrackingEvent } from "@/services/shipping/types";

/**
 * Reads a Shiprocket tracking webhook (fields as in Shiprocket's published webhook type). Unknown
 * fields are ignored. Returns null when there is no AWB to match.
 */
export function parseShiprocketWebhook(body: unknown): { awb: string; tracking: Partial<Tracking> } | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const awb = typeof b.awb === "string" || typeof b.awb === "number" ? String(b.awb).trim() : "";
  if (!/^[A-Za-z0-9-]{4,40}$/.test(awb)) return null;
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const scans = Array.isArray(b.scans) ? b.scans : [];
  const events: TrackingEvent[] = scans
    .filter((s): s is Record<string, unknown> => !!s && typeof s === "object")
    .map((s) => ({
      at: isoDateTime(s.date),
      status: shiprocketStatus(str(s["sr-status-label"])) ?? shiprocketStatus(str(s.activity)),
      activity: str(s.activity || s.status).slice(0, 300),
      location: str(s.location).slice(0, 120) || null,
    }))
    .filter((e) => e.at !== null);
  return {
    awb,
    tracking: {
      status: shiprocketStatus(str(b.shipment_status)) ?? shiprocketStatus(str(b.current_status)),
      courierName: str(b.courier_name).slice(0, 80) || null,
      estimatedDelivery: isoDate(b.etd),
      deliveredAt: isoDateTime(b.delivered_date),
      events,
    },
  };
}
