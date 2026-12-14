import type { Metadata } from "next";
import { ContentPageView } from "@/components/layout/content-page";
import { pages } from "@/features/content/pages";

const page = pages.shipping;

export const metadata: Metadata = { title: page.title, description: page.description };

export default function Page() {
  return <ContentPageView page={page} />;
}
