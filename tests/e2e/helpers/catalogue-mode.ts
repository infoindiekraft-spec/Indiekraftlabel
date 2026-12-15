import { testAdmin } from "./supabase-admin";

/**
 * The app under test reads the catalogue from the local Supabase database when it is
 * configured (.env.local), otherwise from the in-code sample data. The database refuses
 * to publish unpriced products, so the unpriced sample polo is a draft there.
 */
export const catalogueFromDatabase = testAdmin() !== null;
export const SAMPLE_ACTIVE_PRODUCTS = catalogueFromDatabase ? 7 : 8;
