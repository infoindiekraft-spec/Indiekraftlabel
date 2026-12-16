// @vitest-environment node
import { describe, expect, it } from "vitest";
import { tidyHistory } from "@/features/ai/history";
import { MockAiProvider, MOCK_COMMANDS } from "@/services/ai/mock";
import { AiUnavailableError, type AiRequest, type AiTurn } from "@/services/ai/types";

const u = (text: string) => ({ role: "user" as const, text });
const a = (text: string) => ({ role: "assistant" as const, text, toolCalls: [] });

describe("history sent to the model", () => {
  it("joins an unanswered question to the next one, keeping one copy of a repeat", () => {
    expect(tidyHistory([u("hi"), a("hello"), u("where is my order?"), u("IK-2026-000001")])).toEqual([
      u("hi"),
      a("hello"),
      u("where is my order?\n\nIK-2026-000001"),
    ]);
    // Try again sends the same question.
    expect(tidyHistory([u("size M?"), u("size M?")])).toEqual([u("size M?")]);
  });
  it("starts with the customer and drops empty turns", () => {
    expect(tidyHistory([a("orphan"), a(""), u("hi"), a(" "), a("there")])).toEqual([u("hi"), a("there")]);
    expect(tidyHistory([a("only")])).toEqual([]);
  });
  it("does not change the turns it was given", () => {
    const turns = [u("one"), u("two")];
    tidyHistory(turns);
    expect(turns).toEqual([u("one"), u("two")]);
  });
});

describe("mock test commands", () => {
  const req = (turns: AiTurn[], signal?: AbortSignal): AiRequest => ({ system: "", turns, tools: [], maxTokens: 1, signal });
  const mock = new MockAiProvider(() => ({ text: "fine", toolCalls: [], stop: "done" }));

  it("fails, refuses or cuts off on request, like a real provider can", async () => {
    await expect(mock.complete(req([u(`hi ${MOCK_COMMANDS.fail}`)]))).rejects.toMatchObject({ reason: "overloaded" });
    await expect(mock.complete(req([u(MOCK_COMMANDS.timeout)]))).rejects.toBeInstanceOf(AiUnavailableError);
    expect(await mock.complete(req([u(MOCK_COMMANDS.refuse)]))).toMatchObject({ stop: "refused", text: "" });
    expect(await mock.complete(req([u(MOCK_COMMANDS.cutoff)]))).toMatchObject({ stop: "max_tokens", text: "" });
  });
  it("reads only the newest message", async () => {
    // An earlier failed question joined to the new one does not fail it again.
    expect(await mock.complete(req([u(`${MOCK_COMMANDS.fail}\n\nhello`)]))).toMatchObject({ text: "[TEST/MOCK] fine" });
    // Commands in history are ignored.
    expect(await mock.complete(req([u(MOCK_COMMANDS.fail), a("x"), u("hello")]))).toMatchObject({ stop: "done" });
  });
  it("gives up a slow answer when the request is aborted", async () => {
    const controller = new AbortController();
    const pending = mock.complete(req([u(MOCK_COMMANDS.slow)], controller.signal));
    controller.abort();
    await expect(pending).rejects.toMatchObject({ reason: "timeout" });
  });
});
