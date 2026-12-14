/**
 * Site content defaults. In Phase 5 (P5.7) these move to the `site_content`
 * table and become editable in /admin/content. Copy here is deliberately
 * neutral placeholder text: it makes no claims about Indiekraft's products,
 * offers or policies.
 */

export const siteConfig = {
  name: "Indiekraft",
  instagramUrl: "https://www.instagram.com/indiekraftlabel/",
  instagramHandle: "@indiekraftlabel",
  // Owner to supply; shown only when set.
  supportEmail: process.env.SUPPORT_EMAIL || null,
  supportWhatsapp: process.env.SUPPORT_WHATSAPP || null,
};

export const announcement = {
  enabled: true,
  text: "Placeholder announcement — edit in admin",
  href: "/collections",
};

export const navLinks = [
  { label: "New in", href: "/collections/all?flag=new" },
  { label: "Collections", href: "/collections" },
  { label: "Shirts", href: "/collections/all?category=shirts" },
  { label: "Trousers", href: "/collections/all?category=trousers" },
  { label: "About", href: "/about" },
];

export const hero = {
  eyebrow: "Placeholder campaign",
  headline: ["Menswear,", "considered."],
  body: "Placeholder hero copy. Replace with Indiekraft's campaign line in admin.",
  primaryCta: { label: "Shop collection", href: "/collections/all" },
  secondaryCta: { label: "Discover more", href: "/about" },
  image: {
    desktop: { src: "/placeholders/hero-desktop.svg", width: 2400, height: 1350 },
    mobile: { src: "/placeholders/hero-mobile.svg", width: 1200, height: 1800 },
    alt: "Campaign image placeholder",
  },
};

export const brandStory = {
  eyebrow: "The label",
  title: "Placeholder brand story",
  body: [
    "This section will tell Indiekraft's story in the owner's words.",
    "Placeholder text — supply the brand story and it will be edited in admin.",
  ],
  cta: { label: "About Indiekraft", href: "/about" },
  image: { src: "/placeholders/brand-story.svg", width: 1400, height: 1750, alt: "Brand story image placeholder" },
};

export const editorial = {
  eyebrow: "Editorial",
  title: "Placeholder campaign title",
  body: "Placeholder editorial copy for the campaign section.",
  cta: { label: "Shop the edit", href: "/collections/sample-collection-one" },
  images: [
    { src: "/placeholders/campaign-1.svg", width: 1600, height: 2000, alt: "Editorial image placeholder 1" },
    { src: "/placeholders/campaign-2.svg", width: 1600, height: 1100, alt: "Editorial image placeholder 2" },
  ],
};

export const socialGallery = Array.from({ length: 6 }, (_, i) => ({
  src: `/placeholders/social-${i + 1}.svg`,
  width: 1000,
  height: 1000,
  alt: `Social post placeholder ${i + 1}`,
}));

export const footerLinks = [
  {
    title: "Shop",
    links: [
      { label: "All products", href: "/collections/all" },
      { label: "Collections", href: "/collections" },
      { label: "Search", href: "/search" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "Contact", href: "/contact" },
      { label: "FAQ", href: "/faq" },
      { label: "Shipping policy", href: "/shipping-policy" },
      { label: "Return policy", href: "/return-policy" },
    ],
  },
  {
    title: "Indiekraft",
    links: [
      { label: "About", href: "/about" },
      { label: "Privacy policy", href: "/privacy-policy" },
      { label: "Terms", href: "/terms" },
    ],
  },
];
