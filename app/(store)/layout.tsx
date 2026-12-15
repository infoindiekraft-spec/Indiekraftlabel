import { StoreChrome } from "@/components/layout/store-chrome";
import { catalogueHasSamples } from "@/database/catalogue";

export default async function StoreLayout({ children }: LayoutProps<"/">) {
  return <StoreChrome sampleNotice={await catalogueHasSamples()}>{children}</StoreChrome>;
}
