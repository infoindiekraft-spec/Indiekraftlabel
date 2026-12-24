/**
 * Fixed site settings and navigation. Editable content (announcement, homepage sections,
 * Instagram, policy pages) lives in `site_content` and is edited in /admin/content; its
 * defaults are in ./schema.ts.
 */

export const siteConfig = {
  name: "Indiekraft",
  // Shown only when set. The email and WhatsApp number are the owner's customer contacts (2026-12-24).
  supportEmail: process.env.SUPPORT_EMAIL || "info.indiekraft@gmail.com",
  supportWhatsapp: process.env.SUPPORT_WHATSAPP || "+91 98459 77828",
};

export const navLinks = [
  { label: "New in", href: "/collections/all?flag=new" },
  { label: "Men", href: "/collections/men" },
  { label: "Kids", href: "/collections/kids" },
  { label: "Collections", href: "/collections" },
  { label: "About", href: "/about" },
];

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
      { label: "Track your order", href: "/track" },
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
