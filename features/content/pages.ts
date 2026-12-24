/**
 * Static page content. DRAFTS: every page below needs Indiekraft's own wording,
 * and every policy needs owner/legal review before launch. Nothing here states a
 * commitment (timelines, fees, return windows) that Indiekraft has not given:
 * such details are marked "[To be confirmed by Indiekraft]".
 * Moves to admin-editable content in P5.7.
 */

export type Section = { heading: string; body: string[] };
export type ContentPage = {
  title: string;
  description: string;
  draftNotice: "policy" | "content";
  /** True once the text is Indiekraft's own; hides the draft notice. */
  reviewed?: boolean;
  intro?: string;
  sections: Section[];
};

const TBC = "[To be confirmed by Indiekraft]";

export const pages = {
  about: {
    title: "About Indiekraft",
    description: "Indiekraft is where timeless design meets everyday comfort: printed cotton clothing, thoughtfully crafted.",
    draftNotice: "content",
    reviewed: true,
    intro: "Comfort Elevated.",
    sections: [
      {
        heading: "How Indiekraft was born",
        body: [
          "It started on a quiet solo trip to Jaipur to meet my best friend — just us, the city, and its colours.",
          "One afternoon, we wandered into Bapu Bazaar, where fabrics hung like pieces of art and every print carried a little piece of the city’s soul. I picked a few cotton shirts for the men in my life… simple gifts with beautiful stories woven in.",
          "When they wore them, something clicked — the comfort, the craft, the charm felt different. Real. Rare. And in that moment, I knew. If Jaipur could make me feel this way… why not share a piece of it?",
          "So here I am — bringing its prints, softness, and culture to the South, one shirt at a time.",
        ],
      },
      {
        heading: "The label",
        body: [
          "Indiekraft is where timeless design meets everyday comfort. Thoughtfully crafted from soft, breathable fabrics, each piece blends effortless style with elevated comfort. Perfect for your modern lifestyle.",
          "Today that means printed cotton shirts, kurta pyjama sets, three-piece kurta sets and co-ords for kids.",
        ],
      },
      {
        heading: "Our promise",
        body: ["Premium quality fabrics.", "Comfort-focused design.", "Ethically crafted."],
      },
      {
        heading: "Caring for your Indiekraft piece",
        body: ["Hand wash or medium machine wash, inside out. Do not use strong chlorine or alkaline soap. Iron on a low setting or steam iron."],
      },
    ],
  },
  faq: {
    title: "Frequently asked questions",
    description: "Answers to common questions about ordering from Indiekraft.",
    draftNotice: "content",
    sections: [
      {
        heading: "How do I find my size?",
        body: ["Each product page has a size guide. Exact garment measurements will be added by Indiekraft."],
      },
      {
        heading: "Which payment methods can I use?",
        body: [`Payments will be handled securely by Razorpay. Accepted methods: ${TBC}`],
      },
      { heading: "How long does delivery take?", body: [`${TBC} See the shipping policy once published.`] },
      { heading: "Can I return or exchange an item?", body: [`${TBC} See the return policy once published.`] },
      {
        heading: "How do I track my order?",
        body: ["Order tracking will be available from your account and the order tracking page once shipping is connected."],
      },
    ],
  },
  shipping: {
    title: "Shipping policy",
    description: "How Indiekraft ships orders.",
    draftNotice: "policy",
    sections: [
      { heading: "Where we deliver", body: [`${TBC} Serviceable locations in India.`] },
      { heading: "Processing time", body: [`${TBC} Time to dispatch after an order is confirmed.`] },
      { heading: "Delivery time", body: [`${TBC} Typical delivery windows by region.`] },
      { heading: "Shipping charges", body: [`${TBC} Fees, and any free-shipping threshold.`] },
      { heading: "Cash on delivery", body: [`${TBC} Whether cash on delivery is offered.`] },
      { heading: "Tracking", body: ["You will receive tracking details by email once your order ships."] },
      { heading: "Delays and failed deliveries", body: [`${TBC}`] },
    ],
  },
  returns: {
    title: "Return, exchange and refund policy",
    description: "Returns, exchanges, cancellations and refunds at Indiekraft.",
    draftNotice: "policy",
    sections: [
      { heading: "Return window", body: [`${TBC} Number of days after delivery.`] },
      { heading: "Eligible items", body: [`${TBC} Condition requirements and any non-returnable items.`] },
      { heading: "Exchanges", body: [`${TBC}`] },
      { heading: "Cancellations", body: [`${TBC} Whether and until when an order can be cancelled.`] },
      { heading: "Refunds", body: [`${TBC} Refund method and timeline after the return is received.`] },
      { heading: "Damaged or incorrect items", body: [`${TBC}`] },
      { heading: "How to start a return", body: ["Once the return window is published here, you can request a return from the order's page in your account (Account, then Orders). Until then, contact us with your order number."] },
    ],
  },
  privacy: {
    title: "Privacy policy",
    description: "How Indiekraft collects and uses personal data.",
    draftNotice: "policy",
    intro:
      "This draft lists the topics an Indian e-commerce privacy notice usually covers, including under the Digital Personal Data Protection Act, 2023. It must be completed and reviewed by a qualified professional.",
    sections: [
      { heading: "Who we are", body: [`${TBC} Legal entity name, address and contact.`] },
      {
        heading: "Data we collect",
        body: ["Account details, delivery addresses, order history, and messages you send us. Card details are handled by Razorpay and are never stored by Indiekraft."],
      },
      { heading: "Why we use it", body: ["To process and deliver orders, provide support, and, with your consent, send marketing emails."] },
      { heading: "Who we share it with", body: [`Payment, shipping, email and hosting providers needed to run the store. ${TBC} Full list.`] },
      { heading: "How long we keep it", body: [`${TBC}`] },
      { heading: "Your rights", body: [`Access, correction, erasure, withdrawing consent and nominating a representative. ${TBC} How to exercise them.`] },
      { heading: "Grievance officer", body: [`${TBC} Name and contact details.`] },
      { heading: "Changes to this policy", body: [`${TBC}`] },
    ],
  },
  terms: {
    title: "Terms of service",
    description: "Terms for using the Indiekraft website and buying from Indiekraft.",
    draftNotice: "policy",
    intro:
      "This draft lists the topics usually covered. It must be completed and reviewed by a qualified professional, including against the Consumer Protection (E-Commerce) Rules, 2020.",
    sections: [
      { heading: "Seller details", body: [`${TBC} Legal name, address, GSTIN and contact details.`] },
      { heading: "Orders and acceptance", body: [`${TBC}`] },
      { heading: "Prices and taxes", body: [`Prices are in Indian rupees. ${TBC} Whether listed prices include GST.`] },
      { heading: "Payments", body: ["Payments are processed by Razorpay."] },
      { heading: "Shipping, returns and refunds", body: ["See the shipping policy and the return policy."] },
      { heading: "Grievance redressal", body: [`${TBC} Grievance officer and process.`] },
      { heading: "Governing law", body: [`${TBC}`] },
    ],
  },
} satisfies Record<string, ContentPage>;
