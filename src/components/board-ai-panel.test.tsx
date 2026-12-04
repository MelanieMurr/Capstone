import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Effect } from "effect";
import BoardAIPanel from "./board-ai-panel";
import { initialBoard } from "../lib/board/frontend";
afterEach(() => vi.unstubAllEnvs());
const render = () => renderToStaticMarkup(createElement(BoardAIPanel, { board: initialBoard, onConfirmResult: () => Effect.void }));
describe("public deployment AI availability", () => {
  it("offers the billed board assistant without exposing local providers in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const output = render();
    expect(output).toContain("Assistant chat");
    expect(output).toContain("Message the assistant");
    expect(output).toContain('aria-selected="true" aria-controls="assistant-chat-content"');
    expect(output).not.toContain("CoCanvas provides this assistant");
    expect(output).toContain("CoCanvas AI");
    expect(output).toContain("Run AI request");
    expect(output).not.toContain("Continue with ChatGPT");
    expect(output).not.toContain("Local Codex CLI");
    expect(output).toContain('type="checkbox"');
  });
  it("retains selected-note AI in development", () => {
    vi.stubEnv("NODE_ENV", "development");
    const output = render();
    expect(output).toContain("Run AI request"); expect(output).toContain('type="checkbox"');
  });
});
