import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Effect } from "effect";
import { describe, expect, it, vi } from "vitest";
import Workspace from "./workspace";
import BoardAIPanel from "./board-ai-panel";
import { initialBoard } from "../lib/board/frontend";

describe("paused board controls", () => {
  it.each([
    [{ displayName: "Alice", email: "other@example.com" }, "A", "Alice"],
    [{ displayName: "", email: "bob@example.com" }, "B", "bob@example.com"],
    [undefined, "?", "Your account"],
  ] as const)("uses the viewer's identity in both account avatars", (account, initial, label) => {
    const html = renderToStaticMarkup(<Workspace initialDocument={initialBoard} account={account} readOnly />);
    expect(html).toContain(`title="${label}" href="/dashboard">${initial}</a>`);
    expect(html).toContain(`<span class="avatar tiny" title="${label}">${initial}</span>`);
  });
  it("explains hosted AI availability without presenting a working ChatGPT connection", () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const html = renderToStaticMarkup(<BoardAIPanel board={initialBoard} onConfirmResult={() => Effect.void} />);
      expect(html).toContain("CoCanvas AI");
      expect(html).toContain("Run AI request");
      expect(html).not.toContain("Continue with ChatGPT");
    } finally { vi.unstubAllEnvs(); }
  });
  it("keeps inspector navigation outside the disabled editing fieldset", () => {
    const html = renderToStaticMarkup(<Workspace initialDocument={initialBoard} readOnly />);
    const tab = html.indexOf("✦ Assistant");
    const controls = html.indexOf('class="readonly-fields" disabled=""');
    expect(tab).toBeGreaterThan(0); expect(controls).toBeGreaterThan(tab);
    expect(html).toContain('aria-label="Sticky note"');
    expect(html).toMatch(/disabled="" aria-label="Sticky note"/);
  });
  it("keeps provider settings available while generation and insertion are paused", () => {
    vi.stubEnv("NODE_ENV", "development");
    try {
      const html = renderToStaticMarkup(createElement(BoardAIPanel, { board: initialBoard, editingDisabled: true, onConfirmResult: () => Effect.void }));
      const connection = html.indexOf("AI provider");
      const noteControls = html.indexOf('<fieldset disabled=""><legend>Select sticky notes');
      expect(connection).toBeGreaterThan(0); expect(noteControls).toBeGreaterThan(connection);
      expect(html).toContain("You can connect ChatGPT now");
      expect(html).toContain('disabled="">Run AI request');
    } finally { vi.unstubAllEnvs(); }
  });
});
