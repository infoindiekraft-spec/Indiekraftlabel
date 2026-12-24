// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { checkDelivery, clearDeliveryCache, deliveryDateLabel } from "@/features/shipping/delivery";
import { parcel, type ShippingSetup } from "@/services/shipping";
import { MockShippingProvider } from "@/services/shipping/mock";
import { ShippingError, type Serviceability, type ShippingProvider } from "@/services/shipping/types";

const NOW = Date.parse("2026-12-16T06:00:00Z");

function fakeSetup(answer: Serviceability | Error, isMock = false) {
  const calls: { pincode: string; weight: number; value: number }[] = [];
  const provider = {
    name: "shiprocket",
    isMock,
    async checkServiceability(q) {
      calls.push({ pincode: q.deliveryPincode, weight: q.parcel.weightGrams, value: q.declaredValue });
      if (answer instanceof Error) throw answer;
      return answer;
    },
  } as Pick<ShippingProvider, "name" | "isMock" | "checkServiceability"> as ShippingProvider;
  const setup: ShippingSetup = { provider, parcelFor: (u) => parcel(u, 400, "30x25x5") };
  return { setup, calls };
}

const courier = (id: string, over: Partial<{ estimatedDelivery: string | null; etaDays: number | null }> = {}) => ({
  courierId: id,
  courierName: `Courier ${id}`,
  rate: 5000,
  codCharge: null,
  etaDays: 3,
  estimatedDelivery: null,
  codAvailable: false,
  ...over,
});

beforeEach(() => clearDeliveryCache());

describe("checkDelivery", () => {
  it("says nothing when no shipping provider is connected", async () => {
    expect(await checkDelivery({ pincode: "560001", units: 1, value: 100 }, null)).toEqual({ status: "off" });
  });

  it("uses the recommended courier's date", async () => {
    const { setup } = fakeSetup({
      serviceable: true,
      recommendedCourierId: "b",
      couriers: [courier("a", { estimatedDelivery: "2026-12-18" }), courier("b", { estimatedDelivery: "2026-12-20" })],
    });
    expect(await checkDelivery({ pincode: "560001", units: 1, value: 100 }, setup, () => NOW)).toEqual({
      status: "serviceable",
      pincode: "560001",
      estimatedDelivery: "2026-12-20",
      isMock: false,
    });
  });

  it("otherwise uses the slowest quote, never the most optimistic", async () => {
    const { setup } = fakeSetup({
      serviceable: true,
      recommendedCourierId: null,
      couriers: [courier("a", { estimatedDelivery: "2026-12-18" }), courier("b", { estimatedDelivery: null, etaDays: 5 }), courier("c", { etaDays: null })],
    });
    const r = await checkDelivery({ pincode: "560001", units: 1, value: 100 }, setup, () => NOW);
    expect(r).toMatchObject({ status: "serviceable", estimatedDelivery: "2026-12-21" });
  });

  it("is serviceable without a date when no courier quotes one", async () => {
    const { setup } = fakeSetup({ serviceable: true, recommendedCourierId: null, couriers: [courier("a", { etaDays: null })] });
    expect(await checkDelivery({ pincode: "560001", units: 1, value: 100 }, setup, () => NOW)).toMatchObject({ estimatedDelivery: null });
  });

  it("reports PIN codes the couriers cannot reach, and malformed ones without asking", async () => {
    const { setup, calls } = fakeSetup({ serviceable: false });
    expect(await checkDelivery({ pincode: "560099", units: 1, value: 100 }, setup)).toEqual({ status: "unserviceable", pincode: "560099" });
    expect(await checkDelivery({ pincode: "012345", units: 1, value: 100 }, setup)).toEqual({ status: "unserviceable", pincode: "012345" });
    expect(calls).toHaveLength(1);
  });

  it("refuses PIN codes outside Bangalore without asking, with or without a courier", async () => {
    const { setup, calls } = fakeSetup({ serviceable: true, recommendedCourierId: null, couriers: [courier("a")] });
    expect(await checkDelivery({ pincode: "400001", units: 1, value: 100 }, setup)).toEqual({ status: "unserviceable", pincode: "400001" });
    expect(await checkDelivery({ pincode: "400001", units: 1, value: 100 }, null)).toEqual({ status: "unserviceable", pincode: "400001" });
    expect(calls).toHaveLength(0);
  });

  it("turns provider failures into 'unknown' and does not remember them", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { setup, calls } = fakeSetup(new ShippingError("unavailable", "Shiprocket GET /courier/serviceability/: 502", 502));
    expect(await checkDelivery({ pincode: "560001", units: 1, value: 100 }, setup)).toEqual({ status: "unknown", pincode: "560001" });
    await checkDelivery({ pincode: "560001", units: 1, value: 100 }, setup);
    expect(calls).toHaveLength(2);
    expect(error).toHaveBeenCalledWith("[shipping] serviceability failed", "Shiprocket GET /courier/serviceability/: 502");
    error.mockRestore();
  });

  it("asks once per PIN code, parcel and value band for half an hour", async () => {
    let now = NOW;
    const { setup, calls } = fakeSetup({ serviceable: true, recommendedCourierId: null, couriers: [courier("a")] });
    await checkDelivery({ pincode: "560001", units: 1, value: 129_900 }, setup, () => now);
    await checkDelivery({ pincode: "560001", units: 1, value: 149_900 }, setup, () => now);
    expect(calls).toEqual([{ pincode: "560001", weight: 400, value: 150_000 }]);
    await checkDelivery({ pincode: "560001", units: 3, value: 149_900 }, setup, () => now);
    expect(calls.at(-1)).toEqual({ pincode: "560001", weight: 1200, value: 150_000 });
    now += 31 * 60 * 1000;
    await checkDelivery({ pincode: "560001", units: 1, value: 149_900 }, setup, () => now);
    expect(calls).toHaveLength(3);
  });

  it("keeps units within a sane parcel", async () => {
    const { setup, calls } = fakeSetup({ serviceable: false });
    await checkDelivery({ pincode: "560001", units: 0, value: 0 }, setup);
    await checkDelivery({ pincode: "560002", units: 500, value: 0 }, setup);
    expect(calls.map((c) => c.weight)).toEqual([400, 20_000]);
    expect(calls[0].value).toBe(50_000);
  });

  it("marks answers from the TEST/MOCK adapter", async () => {
    const setup: ShippingSetup = { provider: new MockShippingProvider("560001", () => NOW), parcelFor: (u) => parcel(u, 500, "30x25x5") };
    expect(await checkDelivery({ pincode: "560070", units: 1, value: 100 }, setup, () => NOW)).toEqual({
      status: "serviceable",
      pincode: "560070",
      estimatedDelivery: "2026-12-18",
      isMock: true,
    });
    expect(await checkDelivery({ pincode: "999999", units: 1, value: 100 }, setup, () => NOW)).toMatchObject({ status: "unserviceable" });
  });
});

describe("deliveryDateLabel", () => {
  it("names the day in India time", () => {
    expect(deliveryDateLabel("2026-12-19")).toBe("Sat, 19 Dec");
  });
});
