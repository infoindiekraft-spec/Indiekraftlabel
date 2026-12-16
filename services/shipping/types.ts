import type { Database } from "@/types/database";

/** Our shipment status (the `shipment_status` enum in the database). */
export type ShipmentStatus = Database["public"]["Enums"]["shipment_status"];

export type ShippingProviderName = "shiprocket" | "mock";

/** One parcel. Weight in grams, sides in centimetres. */
export type Parcel = {
  weightGrams: number;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
};

/** One courier that can deliver to a PIN code, as the provider quotes it. */
export type CourierOption = {
  courierId: string;
  courierName: string;
  /** What the provider charges the store, in paise. Null when the provider gives no price. */
  rate: number | null;
  /** Extra charge for cash on delivery, in paise, when quoted. */
  codCharge: number | null;
  /** Working days to deliver, when quoted. */
  etaDays: number | null;
  /** Expected delivery date (YYYY-MM-DD), when quoted. */
  estimatedDelivery: string | null;
  codAvailable: boolean;
};

export type Serviceability =
  | { serviceable: false }
  | {
      serviceable: true;
      couriers: CourierOption[];
      /** The provider's recommended courier, when it names one that is in `couriers`. */
      recommendedCourierId: string | null;
    };

export type ServiceabilityQuery = {
  deliveryPincode: string;
  parcel: Parcel;
  cod: boolean;
  /** Value of the goods, in paise. */
  declaredValue: number;
};

export type ShipmentAddress = {
  name: string;
  phone: string;
  email: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  pincode: string;
};

export type ShipmentItem = {
  sku: string;
  name: string;
  units: number;
  /** Price per unit after discount, GST included, in paise. */
  unitPrice: number;
};

export type NewShipment = {
  /** Our order number (IK-YYYY-NNNNNN). Sent as the provider's order id, so it is unique per order. */
  orderNumber: string;
  orderedAt: Date;
  address: ShipmentAddress;
  items: ShipmentItem[];
  paymentMethod: "prepaid" | "cod";
  /** Goods value after discounts, in paise. */
  subTotal: number;
  /** Order discount already taken off `subTotal`, in paise. */
  discount: number;
  /** Shipping charged to the customer, in paise. */
  shippingCharged: number;
  parcel: Parcel;
};

export type CreatedShipment = {
  providerOrderId: string;
  providerShipmentId: string;
};

export type AssignedAwb = {
  awb: string;
  courierId: string | null;
  courierName: string | null;
};

export type TrackingEvent = {
  /** ISO timestamp of the scan, when the provider gives a usable one. */
  at: string | null;
  status: ShipmentStatus | null;
  /** The courier's own words for the scan. */
  activity: string;
  location: string | null;
};

export type Tracking = {
  /** Our status, or null when the provider's status has no match (keep the stored one). */
  status: ShipmentStatus | null;
  courierName: string | null;
  estimatedDelivery: string | null;
  deliveredAt: string | null;
  trackingUrl: string | null;
  /** Newest first. */
  events: TrackingEvent[];
};

/** Why a provider call failed. The provider's own text stays in the server log, never with customers. */
export type ShippingFailure =
  | "not_configured"
  | "auth"
  | "rate_limited"
  | "rejected"
  | "not_found"
  | "unavailable";

export class ShippingError extends Error {
  constructor(
    readonly reason: ShippingFailure,
    message: string,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = "ShippingError";
  }
}

/**
 * The calls Indiekraft makes to a shipping provider. Each adapter maps its API to these shapes, so
 * pages, admin and webhooks never see provider fields.
 */
export interface ShippingProvider {
  readonly name: ShippingProviderName;
  /** True for the labelled TEST/MOCK adapter: nothing it returns is real tracking. */
  readonly isMock: boolean;
  /** Couriers that deliver a parcel from the store's pickup PIN code to this PIN code. */
  checkServiceability(query: ServiceabilityQuery): Promise<Serviceability>;
  /** Creates the provider-side order and shipment. No courier or AWB yet. */
  createShipment(input: NewShipment): Promise<CreatedShipment>;
  /** Assigns a courier and AWB number. With no courierId the provider picks its recommended courier. */
  assignAwb(providerShipmentId: string, courierId?: string): Promise<AssignedAwb>;
  /** Asks the courier to collect the parcel. Returns the scheduled date (YYYY-MM-DD) when known. */
  requestPickup(providerShipmentId: string): Promise<{ pickupDate: string | null }>;
  /** Current tracking for an AWB. */
  track(awb: string): Promise<Tracking>;
  /** Cancels a shipment by AWB (before it is picked up). */
  cancel(awb: string): Promise<void>;
}
