import { formatINR } from "@/lib/money";

/*
 * Transactional email bodies: an HTML version (inline styles, table layout, works without
 * images) and a plain-text version with the same facts. Every value from the database is
 * escaped. Nothing here states a policy, price or date the data does not hold.
 */

export type EmailBody = { subject: string; html: string; text: string; headers?: Record<string, string> };

export type OrderEmailData = {
  orderNumber: string;
  items: { name: string; size: string | null; colour: string | null; quantity: number; lineTotal: number }[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  taxInclusive: boolean;
  address: { name?: string; line1?: string; line2?: string | null; landmark?: string | null; city?: string; state?: string; pincode?: string } | null;
  /** The order page for account holders, the tracking lookup for guests. */
  orderUrl: string;
  orderLinkLabel: string;
  shipment: {
    courier: string | null;
    awb: string | null;
    trackingUrl: string | null;
    estimatedDelivery: string | null;
    isMock: boolean;
  } | null;
};

export type TicketEmailData = {
  ticketNumber: string;
  subject: string;
  /** The staff reply (ticket_reply only). */
  reply?: string;
  /** The ticket page for account holders; guests have none. */
  ticketUrl: string | null;
  supportEmail: string | null;
};

const C = { paper: "#fbf7ee", card: "#ffffff", ink: "#1a1a17", ink2: "#57554c", line: "#dcd8c6", olive: "#4e5d24" };

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** Only http(s) links reach an href. */
function safeUrl(url: string): string | null {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
  } catch {
    return null;
  }
}

function paragraph(text: string): string {
  return `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:${C.ink}">${escapeHtml(text)}</p>`;
}

function muted(text: string): string {
  return `<p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:${C.ink2}">${escapeHtml(text)}</p>`;
}

function button(label: string, url: string): string {
  const href = safeUrl(url);
  if (!href) return "";
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px"><tr><td style="background:${C.ink};border-radius:2px">
<a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;letter-spacing:0.02em">${escapeHtml(label)}</a>
</td></tr></table>`;
}

function quote(text: string): string {
  const body = escapeHtml(text).replaceAll("\n", "<br>");
  return `<div style="margin:0 0 20px;padding:12px 16px;border-left:3px solid ${C.olive};background:${C.paper};font-size:15px;line-height:1.6;color:${C.ink}">${body}</div>`;
}

function layout(opts: { preheader: string; heading: string; body: string; footer?: string }): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(opts.heading)}</title></head>
<body style="margin:0;padding:0;background:${C.paper};font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">${escapeHtml(opts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.paper}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="padding:8px 4px 20px;font-size:20px;letter-spacing:0.18em;text-transform:uppercase;color:${C.ink}">Indiekraft</td></tr>
<tr><td style="background:${C.card};border:1px solid ${C.line};padding:28px 24px">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;font-weight:600;color:${C.ink}">${escapeHtml(opts.heading)}</h1>
${opts.body}
</td></tr>
<tr><td style="padding:16px 4px;font-size:12px;line-height:1.6;color:${C.ink2}">${opts.footer ?? ""}</td></tr>
</table></td></tr></table></body></html>`;
}

function supportFooter(supportEmail: string | null): string {
  return supportEmail
    ? `Questions? Reply to this email or write to ${escapeHtml(supportEmail)}.`
    : "Questions? Use the Help button or the contact page on our website.";
}

function supportFooterText(supportEmail: string | null): string {
  return supportEmail ? `Questions? Reply to this email or write to ${supportEmail}.` : "Questions? Use the Help button or the contact page on our website.";
}

function itemLine(i: OrderEmailData["items"][number]): string {
  const opts = [i.size && `Size ${i.size}`, i.colour].filter(Boolean).join(", ");
  return `${i.name}${opts ? ` (${opts})` : ""} × ${i.quantity}`;
}

function orderSummaryHtml(o: OrderEmailData): string {
  const rows = o.items
    .map(
      (i) => `<tr><td style="padding:8px 0;border-bottom:1px solid ${C.line};font-size:14px;color:${C.ink}">${escapeHtml(itemLine(i))}</td>
<td align="right" style="padding:8px 0;border-bottom:1px solid ${C.line};font-size:14px;color:${C.ink};white-space:nowrap">${formatINR(i.lineTotal)}</td></tr>`,
    )
    .join("");
  const totals = totalLines(o)
    .map(
      ([label, value, strong]) => `<tr><td style="padding:4px 0;font-size:14px;color:${strong ? C.ink : C.ink2};${strong ? "font-weight:600" : ""}">${escapeHtml(label)}</td>
<td align="right" style="padding:4px 0;font-size:14px;color:${strong ? C.ink : C.ink2};${strong ? "font-weight:600" : ""};white-space:nowrap">${escapeHtml(value)}</td></tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 20px">${rows}${totals}</table>`;
}

function totalLines(o: OrderEmailData): [string, string, boolean][] {
  const lines: [string, string, boolean][] = [["Subtotal", formatINR(o.subtotal), false]];
  if (o.discount > 0) lines.push(["Discount", `−${formatINR(o.discount)}`, false]);
  lines.push(["Shipping", o.shipping > 0 ? formatINR(o.shipping) : "Free", false]);
  if (!o.taxInclusive && o.tax > 0) lines.push(["GST", formatINR(o.tax), false]);
  lines.push(["Total", formatINR(o.total), true]);
  if (o.taxInclusive && o.tax > 0) lines.push([`Includes GST of ${formatINR(o.tax)}`, "", false]);
  return lines;
}

function addressLines(a: OrderEmailData["address"]): string[] {
  if (!a) return [];
  return [a.name, a.line1, a.line2, a.landmark, [a.city, a.state].filter(Boolean).join(", "), a.pincode].filter(
    (v): v is string => typeof v === "string" && v.trim() !== "",
  );
}

function addressHtml(a: OrderEmailData["address"]): string {
  const lines = addressLines(a);
  if (!lines.length) return "";
  return `<p style="margin:0 0 4px;font-size:13px;font-weight:600;color:${C.ink}">Delivering to</p>
<p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:${C.ink2}">${lines.map(escapeHtml).join("<br>")}</p>`;
}

function deliveryDate(iso: string | null): string | null {
  if (!iso) return null;
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00+05:30` : iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Kolkata" }).format(d);
}

function shipmentFacts(s: OrderEmailData["shipment"]): string[] {
  if (!s) return [];
  const facts: string[] = [];
  if (s.courier) facts.push(`Courier: ${s.courier}${s.isMock ? " (TEST/MOCK)" : ""}`);
  if (s.awb) facts.push(`Tracking number (AWB): ${s.awb}`);
  const eta = deliveryDate(s.estimatedDelivery);
  if (eta) facts.push(`Estimated delivery: ${eta}`);
  return facts;
}

function courierLink(s: OrderEmailData["shipment"]): string | null {
  return s && !s.isMock && s.trackingUrl ? safeUrl(s.trackingUrl) : null;
}

const ORDER_COPY = {
  order_confirmed: {
    subject: (n: string) => `Order ${n} confirmed`,
    heading: "Thank you, your order is confirmed",
    intro: (n: string) => `We've received your payment for order ${n}. We'll email you again when it ships.`,
  },
  order_shipped: {
    subject: (n: string) => `Order ${n} has shipped`,
    heading: "Your order is on its way",
    intro: (n: string) => `Order ${n} has left us and is with the courier.`,
  },
  order_out_for_delivery: {
    subject: (n: string) => `Order ${n} is out for delivery`,
    heading: "Out for delivery today",
    intro: (n: string) => `The courier has order ${n} out for delivery. Please keep your phone nearby.`,
  },
  order_delivered: {
    subject: (n: string) => `Order ${n} has been delivered`,
    heading: "Delivered",
    intro: (n: string) => `The courier has marked order ${n} as delivered. If anything is wrong with it, let us know.`,
  },
} as const;

export type OrderEmailKind = keyof typeof ORDER_COPY;

export function orderEmail(kind: OrderEmailKind, o: OrderEmailData, supportEmail: string | null): EmailBody {
  const copy = ORDER_COPY[kind];
  const facts = shipmentFacts(o.shipment);
  const courierUrl = courierLink(o.shipment);
  const showSummary = kind === "order_confirmed";

  const html = layout({
    preheader: copy.intro(o.orderNumber),
    heading: copy.heading,
    body: [
      paragraph(copy.intro(o.orderNumber)),
      facts.length ? `<p style="margin:0 0 20px;font-size:14px;line-height:1.7;color:${C.ink}">${facts.map(escapeHtml).join("<br>")}</p>` : "",
      courierUrl ? `<p style="margin:0 0 16px;font-size:14px"><a href="${escapeHtml(courierUrl)}" style="color:${C.olive}">Track with the courier</a></p>` : "",
      button(o.orderLinkLabel, o.orderUrl),
      showSummary ? orderSummaryHtml(o) : "",
      showSummary ? addressHtml(o.address) : "",
      muted(`Order number: ${o.orderNumber}`),
    ].join("\n"),
    footer: supportFooter(supportEmail),
  });

  const text = [
    copy.heading,
    "",
    copy.intro(o.orderNumber),
    ...(facts.length ? ["", ...facts] : []),
    ...(courierUrl ? [`Track with the courier: ${courierUrl}`] : []),
    "",
    `${o.orderLinkLabel}: ${o.orderUrl}`,
    ...(showSummary
      ? ["", ...o.items.map((i) => `${itemLine(i)}: ${formatINR(i.lineTotal)}`), "", ...totalLines(o).map(([l, v]) => (v ? `${l}: ${v}` : l))]
      : []),
    ...(showSummary && addressLines(o.address).length ? ["", "Delivering to:", ...addressLines(o.address)] : []),
    "",
    `Order number: ${o.orderNumber}`,
    "",
    supportFooterText(supportEmail),
  ].join("\n");

  return { subject: copy.subject(o.orderNumber), html, text };
}

export function ticketReceivedEmail(t: TicketEmailData): EmailBody {
  const intro = `We've received your request "${t.subject}". Our team will reply by email.`;
  const ref = `Your reference is ${t.ticketNumber}. Quote it if you contact us about this.`;
  return {
    subject: `We've received your request (${t.ticketNumber})`,
    html: layout({
      preheader: intro,
      heading: "We've got your message",
      body: [paragraph(intro), paragraph(ref), t.ticketUrl ? button("View your request", t.ticketUrl) : ""].join("\n"),
      footer: supportFooter(t.supportEmail),
    }),
    text: ["We've got your message", "", intro, ref, ...(t.ticketUrl ? ["", `View your request: ${t.ticketUrl}`] : []), "", supportFooterText(t.supportEmail)].join("\n"),
  };
}

export function ticketReplyEmail(t: TicketEmailData): EmailBody {
  const intro = `We've replied to your request "${t.subject}" (${t.ticketNumber}).`;
  const howToAnswer = t.ticketUrl
    ? "You can answer on your request page."
    : t.supportEmail
      ? "To answer, reply to this email."
      : `To answer, send us a new request from the contact page and mention ${t.ticketNumber}.`;
  return {
    subject: `Re: ${t.subject} (${t.ticketNumber})`,
    html: layout({
      preheader: intro,
      heading: "A reply from Indiekraft",
      body: [paragraph(intro), quote(t.reply ?? ""), paragraph(howToAnswer), t.ticketUrl ? button("View and reply", t.ticketUrl) : ""].join("\n"),
      footer: supportFooter(t.supportEmail),
    }),
    text: ["A reply from Indiekraft", "", intro, "", t.reply ?? "", "", howToAnswer, ...(t.ticketUrl ? [`View and reply: ${t.ticketUrl}`] : []), "", supportFooterText(t.supportEmail)].join("\n"),
  };
}

/**
 * Both links open a page with a button, so mail scanners that open links cannot confirm or
 * unsubscribe on someone's behalf. `oneClickUrl` takes the mail app's one-click unsubscribe POST.
 */
export function newsletterConfirmEmail(links: { confirmUrl: string; unsubscribeUrl: string; oneClickUrl: string }): EmailBody {
  const intro = "Please confirm that you'd like Indiekraft's newsletter at this address.";
  const ignore = "If you didn't sign up, ignore this email and you won't hear from us.";
  return {
    subject: "Confirm your Indiekraft newsletter sign-up",
    html: layout({
      preheader: intro,
      heading: "One more step",
      body: [paragraph(intro), button("Confirm my sign-up", links.confirmUrl), muted("This link works for 7 days."), muted(ignore)].join("\n"),
      footer: `<a href="${escapeHtml(safeUrl(links.unsubscribeUrl) ?? "")}" style="color:${C.ink2}">Unsubscribe</a>`,
    }),
    text: ["One more step", "", intro, "", `Confirm my sign-up: ${links.confirmUrl}`, "This link works for 7 days.", "", ignore, "", `Unsubscribe: ${links.unsubscribeUrl}`].join("\n"),
    headers: {
      "List-Unsubscribe": `<${links.oneClickUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}
