import type { Metadata } from "next";
import { ContentPageView } from "@/components/layout/content-page";
import { getContent } from "@/database/content";
import { PAGE_BLOCKS } from "@/features/content/schema";

const KEY = "page_shipping";

export async function generateMetadata(): Promise<Metadata> {
  const page = await getContent(KEY);
  return { title: page.title, description: page.description };
}

export default async function Page() {
  return <ContentPageView page={await getContent(KEY)} policy={PAGE_BLOCKS[KEY].policy} />;
}
