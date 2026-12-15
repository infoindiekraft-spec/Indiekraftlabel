import "server-only";
import { getAdminSupabase } from "@/lib/supabase/admin";
import type { CouponError, CouponEvaluation } from "@/types/cart";

/**
 * Evaluates a coupon with the database function `evaluate_coupon`, the same rules order
 * creation applies (under a row lock) when the order is placed.
 */
export async function evaluateCoupon(input: {
  code: string;
  subtotal: number;
  userId?: string | null;
  email?: string | null;
}): Promise<CouponEvaluation> {
  const { data, error } = await getAdminSupabase()
    .rpc("evaluate_coupon", {
      p_code: input.code,
      p_subtotal_paise: input.subtotal,
      ...(input.userId ? { p_user_id: input.userId } : {}),
      ...(input.email ? { p_email: input.email } : {}),
    })
    .single();
  if (error) throw new Error(`coupon evaluate: ${error.code ?? ""} ${error.message}`.trim());
  // Generated types mark every column non-null; the function returns nulls on purpose.
  const row = data as { code: string | null; discount_paise: number; error: CouponError | null; min_cart_paise: number | null };
  return {
    code: row.code ?? input.code,
    discount: row.error ? 0 : row.discount_paise,
    error: row.error,
    minCart: row.min_cart_paise ?? 0,
  };
}
