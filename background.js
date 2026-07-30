const PREVIEW_PATH = "preview.html";

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "REFRESH_DIAGNOSTIC_DATA" && message.requestUrl) {
    fetch(message.requestUrl, { credentials: "include", cache: "no-store" })
      .then((response) => response.json())
      .then((json) => sendResponse({ ok: !json?.code, json, error: json?.message || "" }))
      .catch((error) => sendResponse({ ok: false, error: String(error?.message || error) }));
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
    chrome.tabs.query({ url: ["https://market.m.taobao.com/*"] }, (tabs) => {
      const tab = [...tabs].sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
      if (!tab?.id) {
        sendResponse({ ok: false, error: "没有找到已打开的店铺预览窗口" });
        return;
      }
      chrome.tabs.sendMessage(tab.id, {
        type: "REFRESH_DIAGNOSTIC_SNAPSHOT",
        carouselPolicy: message.carouselPolicy
      }, (result) => {
        const error = chrome.runtime.lastError?.message;
        sendResponse(error ? { ok: false, error } : (result || { ok: false, error: "页面未返回数据" }));
      });
    });
    return true;
  }
});
