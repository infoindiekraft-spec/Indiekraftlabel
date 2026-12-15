import { StoreFrame } from "@/components/layout/store-frame";

export default function StoreLayout({ children }: LayoutProps<"/">) {
  return <StoreFrame>{children}</StoreFrame>;
}
