const when = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

type Message = { id: string; author: string; body: string; created_at: string };

const LABEL = {
  customer: { customer: "You", staff: "Customer" },
  agent: { customer: "Indiekraft team", staff: "Team" },
  assistant: { customer: "Indiekraft Help (assistant)", staff: "Help assistant" },
} as const;

/** A ticket's messages, oldest first. */
export function TicketThread({ messages, audience }: { messages: Message[]; audience: "customer" | "staff" }) {
  if (!messages.length) return <p className="text-sm text-ink-2">No messages yet.</p>;
  return (
    <ol aria-label="Messages" className="space-y-4">
      {messages.map((m) => {
        const label = LABEL[m.author as keyof typeof LABEL]?.[audience] ?? m.author;
        const team = m.author === "agent";
        return (
          <li key={m.id} className={`border p-4 ${team ? "border-ink/30 bg-paper-2" : "border-line"}`}>
            <p className="text-xs text-ink-2">
              <span className="font-medium text-ink">{label}</span> · <time dateTime={m.created_at}>{when.format(new Date(m.created_at))}</time>
            </p>
            <p className="mt-2 whitespace-pre-wrap text-sm [overflow-wrap:anywhere]">{m.body}</p>
          </li>
        );
      })}
    </ol>
  );
}
