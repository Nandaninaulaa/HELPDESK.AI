// @vitest-environment jsdom
import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import TicketTagManager from "./TicketTagManager";

const mocks = vi.hoisted(() => ({ getSession: vi.fn() }));

vi.mock("../lib/supabaseClient", () => ({
  supabase: { auth: { getSession: mocks.getSession } },
}));

vi.mock("../../config", () => ({
  API_CONFIG: { BACKEND_URL: "https://helpdesk.test" },
}));

let container;
let root;

const popularTags = [
  { tag: "network-outage", count: 8 },
  { tag: "vpn-access", count: 4 },
];

async function flushPromises() {
  for (let index = 0; index < 5; index += 1) {
    await Promise.resolve();
  }
}

async function renderTicketTagManager() {
  await act(async () => {
    root.render(
      <TicketTagManager ticketId="ticket-1" companyId="company-1" />
    );
    await flushPromises();
  });
}

async function searchFor(query) {
  const input = container.querySelector('input[aria-label="Add custom tag"]');
  const setter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    "value"
  ).set;

  await act(async () => {
    setter.call(input, query);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });

  await act(async () => {
    vi.advanceTimersByTime(200);
  });

  return input;
}

describe("TicketTagManager fuzzy autocomplete Enter behavior", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;

    mocks.getSession.mockResolvedValue({
      data: { session: { access_token: "test-token" } },
    });

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async (url) => ({
        ok: true,
        json: async () =>
          String(url).includes("/api/tags/popular/")
            ? { success: true, popular_tags: popularTags }
            : { success: true, tags: [] },
      }))
    );

    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it("creates the typed custom tag when no suggestion is highlighted", async () => {
    await renderTicketTagManager();
    const input = await searchFor("network");

    expect(container.querySelector('[role="option"]')?.textContent).toContain(
      "#network-outage"
    );

    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
          cancelable: true,
        })
      );
    });

    expect(
      container.querySelector('[aria-label="Remove tag network"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="Remove tag network-outage"]')
    ).toBeNull();
  });

  it("does not intercept ArrowDown or Enter during IME composition", async () => {
    await renderTicketTagManager();
    const input = await searchFor("network");

    await act(async () => {
      const arrowDown = new KeyboardEvent("keydown", {
        key: "ArrowDown",
        isComposing: true,
        bubbles: true,
        cancelable: true,
      });
      input.dispatchEvent(arrowDown);
      expect(arrowDown.defaultPrevented).toBe(false);
    });

    expect(input.getAttribute("aria-activedescendant")).toBeNull();

    await act(async () => {
      const enter = new KeyboardEvent("keydown", {
        key: "Enter",
        isComposing: true,
        bubbles: true,
        cancelable: true,
      });
      input.dispatchEvent(enter);
      expect(enter.defaultPrevented).toBe(false);
    });

    expect(input.value).toBe("network");
    expect(container.querySelector('[aria-label="Remove tag network"]')).toBeNull();
    expect(container.querySelector('[aria-label="Remove tag network-outage"]')).toBeNull();
  });

  it("selects the highlighted suggestion after ArrowDown and Enter", async () => {
    await renderTicketTagManager();
    const input = await searchFor("network");

    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowDown",
          bubbles: true,
          cancelable: true,
        })
      );
    });

    expect(input.getAttribute("aria-activedescendant")).toBe(
      "ticket-tag-autocomplete-0"
    );

    await act(async () => {
      input.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
          cancelable: true,
        })
      );
    });

    expect(
      container.querySelector('[aria-label="Remove tag network-outage"]')
    ).not.toBeNull();
    expect(
      container.querySelector('[aria-label="Remove tag network"]')
    ).toBeNull();
  });
});
