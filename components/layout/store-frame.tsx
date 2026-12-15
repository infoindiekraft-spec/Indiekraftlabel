import type { ReactNode } from "react";
import { catalogueHasSamples } from "@/database/catalogue";
import { getContent } from "@/database/content";
import { isSupabaseConfigured } from "@/lib/env.public";
import { getAiProvider } from "@/services/ai";
import { StoreChrome } from "./store-chrome";

/** The storefront frame with its editable content (announcement, Instagram link). */
export async function StoreFrame({ children }: { children: ReactNode }) {
  const [sampleNotice, announcement, social] = await Promise.all([catalogueHasSamples(), getContent("announcement"), getContent("social")]);
  return (
    <StoreChrome
      stylist={isSupabaseConfigured() && getAiProvider() !== null}
      sampleNotice={sampleNotice} announcement={announcement} instagram={{ url: social.instagramUrl, handle: social.instagramHandle }}>
      {children}
    </StoreChrome>
  );
}
