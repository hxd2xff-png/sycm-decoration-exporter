importScripts("shared/page-context.js");

const PREVIEW_PATH = "preview.html";
const diagnosticRequests = new Map();
const DIAGNOSTIC_TIMEOUT_MS = 15000;
const diagnosticRequestKey = (requestUrl) => {
  try {
    const url = new URL(requestUrl);
    url.searchParams.delete("_");
    return url.href;
  } catch {
    return String(requestUrl || "");
  }
};
const fetchDiagnostic = (requestUrl) => {
  const key = diagnosticRequestKey(requestUrl);
  if (diagnosticRequests.has(key)) return diagnosticRequests.get(key);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DIAGNOSTIC_TIMEOUT_MS);
  const request = fetch(requestUrl, {
    credentials: "include",
    cache: "no-store",
    signal: controller.signal
  })
    .then((response) => response.json())
    .then((json) => ({ ok: !json?.code, json, error: json?.message || "" }))
    .catch((error) => ({
      ok: false,
      error: error?.name === "AbortError"
        ? "取数请求超时，请确认网络或 VPN 状态后重试"
        : String(error?.message || error)
    }))
    .finally(() => clearTimeout(timeout))
    .finally(() => diagnosticRequests.delete(key));
  diagnosticRequests.set(key, request);
  return request;
};
const tabMatchesDiagnosticContext = (tab, expected) => new Promise((resolve) => {
  if (!expected) {
    resolve(true);
    return;
  }
  chrome.tabs.sendMessage(tab.id, { type: "GET_DIAGNOSTIC_PAGE_CONTEXT" }, (result) => {
    void chrome.runtime.lastError;
    const pageContext = result?.pageContext || null;
    resolve(pageContext
      ? SycmPageContext.contextsMatch(pageContext, expected)
      : SycmPageContext.matchesDiagnosticContext(tab.url, expected));
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "TOOLS_PAGE_EVENT") {
    sendResponse({ ok: true, accepted: false, reason: "仅保留页面事件兼容桥，不执行账号写入或远程操作" });
    return;
  }
  if (message?.type === "GET_TOOLS_COOKIES") {
    const url = message.url || sender?.tab?.url;
    if (!url) { sendResponse({ ok: false, error: "missing url" }); return; }
    chrome.cookies.getAll({ url }, (cookies) => {
      const error = chrome.runtime.lastError?.message;
      sendResponse(error ? { ok: false, error } : {
        ok: true,
        cookies: (cookies || []).map(({ name, value, domain, path, secure, httpOnly, expirationDate }) =>
          ({ name, value, domain, path, secure, httpOnly, expirationDate }))
      });
    });
    return true;
  }
  if (message?.type === "REFRESH_DIAGNOSTIC_DATA" && message.requestUrl) {
    fetchDiagnostic(message.requestUrl).then(sendResponse);
    return true;
  }
  if (message?.type === "OPEN_PREVIEW") {
    const url = chrome.runtime.getURL(PREVIEW_PATH);
    chrome.windows.create({ url, type: "popup", width: 1420, height: 880 }, (win) => {
      sendResponse({ ok: Boolean(win), windowId: win?.id ?? null });
    });
    return true;
  }
  if (message?.type === "GET_ACTIVE_TAB") {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      sendResponse({ tabId: tab?.id ?? null, url: tab?.url ?? "" });
    });
    return true;
  }
  if (message?.type === "REFRESH_CURRENT_DIAGNOSTIC") {
    chrome.tabs.query({ url: ["https://market.m.taobao.com/*"] }, async (tabs) => {
      const matchResults = await Promise.all(tabs.map(async (tab) => ({
        tab,
        matches: await tabMatchesDiagnosticContext(tab, message.pageContext || null)
      })));
      const matchingTabs = matchResults.filter((entry) => entry.matches).map((entry) => entry.tab);
      const tab = [...matchingTabs].sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
      if (!tab?.id) {
        sendResponse({ ok: false, error: message.pageContext
          ? "没有找到与当前店铺、页面和日期完全匹配的预览窗口"
          : "没有找到已打开的店铺预览窗口" });
        return;
      }
      chrome.tabs.sendMessage(tab.id, {
         type: "REFRESH_DIAGNOSTIC_SNAPSHOT",
         carouselPolicy: message.carouselPolicy,
         multiHotspotBlockIds: message.multiHotspotBlockIds,
         pageContext: message.pageContext || null
      }, (result) => {
        const error = chrome.runtime.lastError?.message;
        sendResponse(error ? { ok: false, error } : (result || { ok: false, error: "页面未返回数据" }));
      });
    });
    return true;
  }
});
