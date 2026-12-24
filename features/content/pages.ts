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
    reviewed: true,
    sections: [
      {
        heading: "Where do you deliver?",
        body: ["We currently deliver across Bangalore. Enter your PIN code on any product page to check."],
      },
      {
        heading: "How long does delivery take?",
        body: ["Orders are generally dispatched within 2 business days. Delivery usually takes 3-4 business days, depending on the delivery location."],
      },
      {
        heading: "How much is shipping?",
        body: ["Shipping is ₹100. Orders of ₹2,000 or more ship free."],
      },
      {
        heading: "Which payment methods can I use?",
        body: ["UPI, debit and credit cards, and net banking, processed through a secure payment gateway. We do not offer cash on delivery."],
      },
      {
        heading: "Can I return or exchange an item?",
        body: ["Yes, you can request a return or exchange within 5 days of receiving your order. See the return policy for the conditions."],
      },
      {
        heading: "How do I track my order?",
        body: ["Use the Track your order page, or open the order in your account."],
      },
      {
        heading: "How do I find my size?",
        body: ["Each product page lists the sizes available. If you are not sure, message us on Instagram at @indiekraftlabel before you order."],
      },
    ],
  },
  shipping: {
    title: "Shipping and delivery policy",
    description: "Where Indiekraft delivers, how long it takes and what shipping costs.",
    draftNotice: "policy",
    reviewed: true,
    intro:
      "At Indiekraft, we strive to make your shopping experience as comfortable as wearing our clothes! We carefully pack every order and ensure it reaches you in the best condition.",
    sections: [
      { heading: "Delivery locations", body: ["We currently deliver across Bangalore."] },
      {
        heading: "Delivery timeline",
        body: ["Orders are generally dispatched within 2 business days. Delivery usually takes 3-4 business days, depending on the delivery location."],
      },
      {
        heading: "Shipping charges",
        body: [
          "The standard shipping rate is ₹100. Orders of ₹2,000 or more ship free.",
          "Any additional charges for remote locations or special delivery requirements will be communicated before order confirmation.",
        ],
      },
      { heading: "Cash on delivery", body: ["We do not offer cash on delivery."] },
      { heading: "Payment methods", body: ["We accept UPI payments, debit and credit cards, and net banking. All online payments are processed through secure payment gateways."] },
    ],
  },
  returns: {
    title: "Returns, exchanges and refund policy",
    description: "Returns, exchanges and refunds at Indiekraft.",
    draftNotice: "policy",
    reviewed: true,
    sections: [
      {
        heading: "Returns and exchanges",
        body: [
          "Returns or exchanges can be requested within 5 days of receiving the order.",
          "Products showing signs of use, washing or damage caused after delivery will not be eligible for return or exchange.",
        ],
      },
      {
        heading: "Damaged, defective or incorrect products",
        body: ["Please report any damaged, defective or incorrect product as soon as you receive it, along with photographs."],
      },
      {
        heading: "Non-returnable products",
        body: ["Products purchased during special sales, clearance offers or promotional events may not be eligible for returns, unless they are defective or incorrectly delivered."],
      },
      {
        heading: "Refunds",
        body: [
          "Approved refunds will be processed to the original payment method within 2 business days.",
          "Shipping charges, if applicable, may be non-refundable.",
        ],
      },
      {
        heading: "How to start a return",
        body: ["Open the order in your account (Account, then Orders) and request a return. If you checked out as a guest, send us a message from the contact page with your order number."],
      },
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
