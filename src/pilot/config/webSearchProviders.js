/** Provider IDs are shared by YAML validation, the tool and settings. */
export const WEB_SEARCH_PROVIDERS = ["glm", "tavily", "serper", "brave", "baidu", "bocha", "exa", "serpapi", "custom"];
export const SERPAPI_ENGINES = ["google", "bing", "baidu", "duckduckgo", "yahoo", "yandex"];
export const WEB_SEARCH_ENDPOINTS = {
    glm: "https://api.z.ai/api/paas/v4/web_search",
    tavily: "https://api.tavily.com/search",
    serper: "https://google.serper.dev/search",
    brave: "https://api.search.brave.com/res/v1/web/search",
    baidu: "https://qianfan.baidubce.com/v2/ai_search/web_search",
    bocha: "https://api.bocha.cn/v1/web-search",
    exa: "https://api.exa.ai/search",
    serpapi: "https://serpapi.com/search.json",
};
export const WEB_SEARCH_DOCS = {
    glm: "https://docs.z.ai/api-reference/tools/web-search",
    tavily: "https://docs.tavily.com/documentation/api-reference/endpoint/search",
    serper: "https://serper.dev/",
    brave: "https://api-dashboard.search.brave.com/app/documentation/web-search/get-started",
    baidu: "https://ai.baidu.com/ai-doc/AppBuilder/pmaxd1hvy",
    bocha: "https://github.com/Bocha-Labs/bocha-skills/tree/main/bocha-web-search",
    exa: "https://exa.ai/docs/reference/search",
    serpapi: "https://serpapi.com/search-api",
};
export function isWebSearchProvider(value) {
    return WEB_SEARCH_PROVIDERS.includes(value);
}
export function isSerpApiEngine(value) {
    return SERPAPI_ENGINES.includes(value);
}
