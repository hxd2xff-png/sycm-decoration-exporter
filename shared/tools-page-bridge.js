(function () {
  if (window.__SYCM_TOOLS_PAGE_BRIDGE__) return;
  window.__SYCM_TOOLS_PAGE_BRIDGE__ = true;
  let publishTimer = null;
  let publishInFlight = false;
  let lastSignature = "";
  const schedulePublish = () => {
    clearTimeout(publishTimer);
    publishTimer = setTimeout(() => publish(), 200);
  };
  const publish = async () => {
    if (publishInFlight) return;
    const pageinfo = window.__vmGlobalData__ ?? null;
    const signature = JSON.stringify({
      pageinfo,
      globalData: window.globalData ?? null,
      globalInfo: window.globalInfo ?? null,
      tokenValue: window.tokenValue ?? ""
    });
    if (signature === lastSignature) return;
    publishInFlight = true;
    lastSignature = signature;
    let moduleList = [];
    let moduleListError = "";
    if (pageinfo?.sellerId && pageinfo?.shopId && pageinfo?.pageId) {
      const url = `https://alisitecdn.m.taobao.com/minidata/shop/index/downgrade.htm?pathInfo=shop/index2&userId=${encodeURIComponent(pageinfo.sellerId)}&shopId=${encodeURIComponent(pageinfo.shopId)}&pageId=${encodeURIComponent(pageinfo.pageId)}`;
      try {
        const response = await fetch(url, { credentials: "include" });
        const json = await response.json();
        moduleList = json?.module?.moduleList || [];
      } catch (error) {
        moduleListError = String(error?.message || error);
      }
    }
    const payload = {
      pageinfo,
      globalData: window.globalData ?? null,
      globalInfo: window.globalInfo ?? null,
      tokenValue: window.tokenValue ?? "",
      moduleList,
      modObj: Object.fromEntries(moduleList.map((entry) => [entry.widgetId, entry])),
      moduleListError
    };
    const write = (selector, value, tag = "p") => {
      const node = document.querySelector(selector) || document.createElement(tag);
      if (selector === ".gmpageinfo") node.className = "gmpageinfo";
      else node.id = selector.slice(1);
      node.textContent = typeof value === "string" ? value : JSON.stringify(value);
      node.style.display = "none";
      if (!node.isConnected) (document.body || document.documentElement).appendChild(node);
    };
    // Keep the data in the bridge payload; duplicating the full page globals
    // into hidden DOM nodes can exhaust memory on large merchant pages.
    write("#detoken", payload.tokenValue, "span");
    window.__SYCM_TOOLS_TEMPLATE_DATA__ = payload;
    window.postMessage({ source: "SYCM_TOOLS_PAGE_BRIDGE", type: "TOOLS_PAGE_GLOBALS", payload }, location.origin);
    publishInFlight = false;
  };
  schedulePublish();
  window.addEventListener("load", schedulePublish, { once: true });
  setTimeout(schedulePublish, 800);
})();
