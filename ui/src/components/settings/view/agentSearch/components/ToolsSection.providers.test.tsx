import { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import type { PilotDeckConfig } from "../../modelPool/types";
import en from "../../../../../i18n/locales/en/settings.json";
import zh from "../../../../../i18n/locales/zh-CN/settings.json";
import { SERPAPI_ENGINES, WEB_SEARCH_DOCS, WEB_SEARCH_PROVIDERS } from "../../../../../../../src/pilot/config/webSearchProviders.js";
import ToolsSection from "./ToolsSection";
const fetch = vi.hoisted(() => vi.fn());
vi.mock("../../../../../utils/api", () => ({ authenticatedFetch: fetch }));
afterEach(() => { cleanup(); fetch.mockReset(); });

async function mount(initial: PilotDeckConfig, lng = "en") {
  const i18n = createInstance();
  await i18n.init({
    lng, defaultNS: "settings", interpolation: { escapeValue: false },
    resources: { en: { settings: en }, "zh-CN": { settings: zh } },
  });
  let saved = initial;
  function Harness() {
    const [config, setConfig] = useState(saved);
    return <I18nextProvider i18n={i18n}>
      <ToolsSection config={config} onChange={next => {
        saved = next;
        setConfig(next);
      }} />
    </I18nextProvider>;
  }
  let view = render(<Harness />);
  return {
    get webSearch() { return saved.tools?.webSearch; },
    remount() {
      view.unmount();
      view = render(<Harness />);
    },
  };
}

it.each(["en", "zh-CN"])("shows readable provider/engine labels in %s and tests the selected engine", async lng => {
  const settings = await mount({
    tools: { webSearch: { enabled: true, provider: "serpapi", searchEngine: "yahoo", apiKey: "********" } },
  }, lng);
  const provider = screen.getByLabelText(lng === "en" ? "Search provider" : "搜索提供商");
  const help = screen.getByRole("link");
  expect(help.getAttribute("href")).toBe(WEB_SEARCH_DOCS.serpapi);
  expect(help.getAttribute("target")).toBe("_blank");
  fireEvent.focus(help);
  await waitFor(() => expect(screen.getByRole("tooltip").textContent).toContain("SerpAPI"));
  fireEvent.keyDown(help, { key: "Escape" });
  expect(screen.queryByRole("tooltip")).toBe(null);
  expect(Array.from(provider.querySelectorAll("option"), option => option.value)).toEqual(WEB_SEARCH_PROVIDERS);
  for (const option of provider.querySelectorAll("option")) expect(option.textContent).not.toContain("pilotDeckConfig.");
  expect(screen.getByRole("option", { name: "Serper (Google)" })).toBeTruthy();
  expect(screen.getByRole("option", { name: "Brave Search" })).toBeTruthy();
  const engine = () => screen.getByLabelText<HTMLSelectElement>(lng === "en" ? "Search engine" : "搜索引擎");
  expect(Array.from(engine().options, option => option.value)).toEqual(SERPAPI_ENGINES);
  expect(engine().value).toBe("yahoo");
  fetch.mockResolvedValue({ json: async () => ({ ok: true, organicCount: 1 }) });
  const testConnection = async (expected: string) => {
    fetch.mockClear();
    fireEvent.click(screen.getByRole("button", { name: lng === "en" ? "Test connection" : "测试连接" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ provider: "serpapi", searchEngine: expected, apiKey: "********" });
  };
  await testConnection("yahoo");
  fireEvent.change(engine(), { target: { value: "bing" } });
  expect(settings.webSearch?.providers?.serpapi).toEqual({ apiKey: "********", searchEngine: "bing" });
  await testConnection("bing");
  fireEvent.change(provider, { target: { value: "baidu" } });
  expect(settings.webSearch?.apiKey).toBeUndefined();
  expect(settings.webSearch?.providers?.serpapi).toEqual({ apiKey: "********", searchEngine: "bing" });
  fireEvent.change(provider, { target: { value: "serpapi" } });
  expect(engine().value).toBe("bing");
});

it("keeps separately edited keys after switching, toggling and remounting", async () => {
  const settings = await mount({
    tools: { webSearch: { enabled: true, provider: "glm", apiKey: "glm-original" } },
  });
  const key = () => screen.getByLabelText("API key") as HTMLInputElement;
  const select = (value: string) => fireEvent.change(screen.getByLabelText("Search provider"), { target: { value } });
  expect(key().value).toBe("glm-original");
  select("tavily");
  expect(key().value).toBe("");
  editField("API key", "tavily-saved");
  select("glm");
  expect(key().value).toBe("glm-original");
  editField("API key", "glm-updated");
  select("tavily");
  expect(key().value).toBe("tavily-saved");
  fireEvent.click(screen.getByRole("switch"));
  fireEvent.click(screen.getByRole("switch"));
  expect(key().value).toBe("tavily-saved");
  fetch.mockResolvedValue({ json: async () => ({ ok: true }) });
  fireEvent.click(screen.getByRole("button", { name: "Test connection" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toMatchObject({ provider: "tavily", apiKey: "tavily-saved" });
  settings.remount();
  expect(key().value).toBe("tavily-saved");
  select("glm");
  expect(key().value).toBe("glm-updated");
  expect(settings.webSearch?.providers?.tavily?.apiKey).toBe("tavily-saved");
});

const customSearch = {
  provider: "custom", endpoint: "https://search.example/api", apiKey: "********",
  customProvider: { auth: "queryApiKey", method: "GET" },
} as const;

function editField(label: string, value: string) {
  const input = screen.getByLabelText(label);
  const row = within(input.closest<HTMLElement>(".search-setting-row")!);
  fireEvent.click(row.getByRole("button", { name: "Edit" }));
  fireEvent.change(input, { target: { value } });
  fireEvent.click(row.getByRole("button", { name: "Save" }));
}

it.each(["bearer", "queryApiKey", "bodyApiKey", "headerApiKey", "none"] as const)(
  "preserves %s search authentication when saving a new key", async auth => {
    const customProvider = { ...customSearch.customProvider, auth };
    const settings = await mount({ tools: { webSearch: { ...customSearch, customProvider } } });
    editField("API key", "new-key");
    expect(settings.webSearch?.providers?.custom).toMatchObject({ apiKey: "new-key", customProvider });
  },
);

it("preserves custom search authentication when testing and migrating a legacy endpoint", async () => {
  const settings = await mount({ tools: { webSearch: customSearch } });
  fetch.mockResolvedValue({ ok: true, json: async () => ({ ok: true }) });
  fireEvent.click(screen.getByRole("button", { name: "Test connection" }));
  await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
  expect(JSON.parse(fetch.mock.calls[0][1].body).customProvider).toEqual(customSearch.customProvider);
  editField("Endpoint", "https://search.example/new");
  expect(settings.webSearch?.providers?.custom).toEqual({
    endpoint: "https://search.example/new", customProvider: customSearch.customProvider,
  });
});

it("saves a changed custom URL without forwarding its masked key and survives remount", async () => {
  const settings = await mount({ tools: { webSearch: { enabled: true, provider: "custom", providers: {
    custom: { endpoint: "https://old.example/search", apiKey: "********", customProvider: { auth: "bearer", method: "POST" } },
    glm: { apiKey: "********" },
  } } } });
  editField("Endpoint", " https://new.example/search ");
  expect(settings.webSearch?.providers?.custom).toMatchObject({ endpoint: "https://new.example/search" });
  expect(settings.webSearch?.providers?.custom?.apiKey).toBeUndefined();
  expect(settings.webSearch?.providers?.glm?.apiKey).toBe("********");
  settings.remount();
  expect(screen.getByLabelText<HTMLInputElement>("Endpoint").value).toBe("https://new.example/search");
});
