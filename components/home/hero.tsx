import { ArrowDown } from "lucide-react";
import { getImageProps } from "next/image";
import Link from "next/link";
import { SplitReveal } from "@/components/motion/split-reveal";
import { FadeIn } from "@/components/motion/fade-in";
import { buttonClass } from "@/components/ui/button";
import type { ContentOf } from "@/features/content/schema";
import { mediaUrl } from "@/lib/media";
import { HeroMedia } from "./hero-media";

export function Hero({ content }: { content: ContentOf<"hero"> }) {
  const common = { sizes: "100vw", preload: true };
  const source = (i: ContentOf<"hero">["desktop"]) => ({ src: mediaUrl(i.path), width: i.width, height: i.height, alt: i.alt });
  const {
    props: { srcSet: desktop },
  } = getImageProps({ ...common, ...source(content.desktop) });
  const {
    props: { srcSet: mobile, ...rest },
  } = getImageProps({ ...common, ...source(content.mobile) });

  return (
    <section
      aria-label="Featured campaign"
      className="relative flex min-h-[max(560px,calc(100svh-9rem))] flex-col overflow-hidden bg-paper-2 text-paper md:min-h-[max(620px,calc(100svh-10rem))]"
    >
      <HeroMedia>
        <picture>
          <source media="(min-width: 768px)" srcSet={desktop} />
          <source srcSet={mobile} />
          {/* Plain <img> on purpose: art direction via getImageProps (Next docs). */}
          <img {...rest} alt={content.mobile.alt} className="h-full w-full object-cover" />
        </picture>
      </HeroMedia>
      {/* Scrims keep light text readable on any photograph. */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-full bg-linear-to-t from-ink/85 via-ink/45 via-45% to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-linear-to-b from-ink/50 to-transparent md:hidden" />

      <div className="relative mx-auto flex w-full max-w-[1600px] flex-1 flex-col justify-between px-gutter pb-8 pt-6 md:justify-end md:pb-10">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12 md:items-end">
          <div className="md:col-span-7">
            <FadeIn delay={0.1}>
              <p className="text-micro uppercase tracking-[0.12em] text-paper/80">{content.eyebrow}</p>
            </FadeIn>
            <SplitReveal
              as="h1"
              lines={content.headline}
              delay={0.2}
              className="mt-4 font-display text-display-l"
            />
          </div>
          <FadeIn delay={0.7} className="md:col-span-5 md:justify-self-end">
            <p className="max-w-sm text-sm text-paper/85">{content.body}</p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={content.primaryCta.href} className={buttonClass("inverse")}>
                {content.primaryCta.label}
              </Link>
              {content.secondaryCta ? (
                <Link href={content.secondaryCta.href} className={buttonClass("inverse-outline")}>
                  {content.secondaryCta.label}
                </Link>
              ) : null}
            </div>
          </FadeIn>
        </div>

        {/* Decorative: the brand name is already announced by the header link. */}
        <div aria-hidden className="order-first md:order-last">
          <SplitReveal
          lines={["INDIEKRAFT"]}
          by="letter"
          delay={0.35}
          stagger={0.04}
          className="block whitespace-nowrap text-center font-display text-[14.2vw] leading-[0.85] tracking-[-0.02em] md:mt-12 md:text-[14.5vw] 2xl:text-[min(14.5vw,232px)]"
        />
        </div>

        <a
          href="#home-content"
          className="absolute bottom-6 right-gutter hidden items-center gap-2 text-micro uppercase tracking-[0.12em] text-paper/80 hover:text-paper md:flex"
        >
          Scroll <ArrowDown size={14} className="motion-safe:animate-bounce" aria-hidden />
        </a>
      </div>
    </section>
  );
}
