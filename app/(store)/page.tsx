import { Hero } from "@/components/home/hero";
import { hero } from "@/features/content/site-content";

export default function HomePage() {
  return (
    <>
      <Hero content={hero} />
      <div id="home-content" />
    </>
  );
}
