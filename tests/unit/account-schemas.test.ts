import { describe, expect, it } from "vitest";
import { addressSchema, profileSchema } from "@/features/account/schemas";
import { fieldErrors } from "@/features/auth/schemas";
import { normaliseIndianMobile } from "@/lib/india";

describe("normaliseIndianMobile", () => {
  it.each([
    ["9876543210", "+919876543210"],
    ["98765 43210", "+919876543210"],
    ["+91 98765-43210", "+919876543210"],
    ["09876543210", "+919876543210"],
    ["919876543210", "+919876543210"],
  ])("accepts %s", (input, out) => expect(normaliseIndianMobile(input)).toBe(out));

  it.each(["12345", "5876543210", "98765432101", "abc"])("rejects %s", (input) =>
    expect(normaliseIndianMobile(input)).toBeNull(),
  );
});

describe("profileSchema", () => {
  it("treats an empty phone as no phone", () => {
    expect(profileSchema.parse({ full_name: "", phone: "", marketing_opt_in: false })).toEqual({
      full_name: null,
      phone: null,
      marketing_opt_in: false,
    });
  });

  it("gives a readable phone error", () => {
    const r = profileSchema.safeParse({ full_name: "A", phone: "12345", marketing_opt_in: false });
    expect(r.success).toBe(false);
    if (!r.success) expect(fieldErrors(r.error).phone).toBe("Enter a 10-digit Indian mobile number.");
  });
});

describe("addressSchema", () => {
  const valid = {
    name: "Asha",
    phone: "9876543210",
    line1: "12 MG Road",
    line2: "",
    landmark: "",
    city: "Pune",
    state: "Maharashtra",
    pincode: "411001",
    is_default: false,
  };

  it("accepts a valid Indian address", () => {
    expect(addressSchema.parse(valid)).toMatchObject({ phone: "+919876543210", line2: null });
  });

  it("rejects bad PIN codes and unknown states", () => {
    const r = addressSchema.safeParse({ ...valid, pincode: "012345", state: "Atlantis" });
    expect(r.success).toBe(false);
    if (!r.success) {
      const errors = fieldErrors(r.error);
      expect(errors.pincode).toBe("Enter a 6-digit PIN code.");
      expect(errors.state).toBe("Choose a state.");
    }
  });
});
