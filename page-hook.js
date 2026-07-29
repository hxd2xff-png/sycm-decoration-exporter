(() => {
  if (window.__SYCM_DECORATION_EXPORT_HOOK__) return;
  window.__SYCM_DECORATION_EXPORT_HOOK__ = true;

  const MAX_BODY_CHARS = 8 * 1024 * 1024;
  const interesting = (url) =>
    /sycm|decorate|decoration|module|diagnos|shop|page|wireless|portal/i.test(String(url || ""));

  const publish = (kind, url, payload) => {
    if (!interesting(url) || payload == null) return;
    let data = payload;
    if (typeof data === "string" && data.length > MAX_BODY_CHARS) return;
    window.postMessage({
      source: "SYCM_DECORATION_EXPORTER",
      type: "NETWORK_DATA",
      kind,
      url: String(url || ""),
      capturedAt: Date.now(),
      payload: data
    }, location.origin);
  };

  const originalFetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await originalFetch.apply(this, args);
    try {
      const url = typeof args[0] === "string" ? args[0] : args[0]?.url;
      if (interesting(url)) {
        const clone = response.clone();
        const text = await clone.text();
        try { publish("fetch", url, JSON.parse(text)); }
        catch { publish("fetch", url, text); }
      }
    } catch (_) {}
    return response;
  };

  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    this.__sycmExportUrl = url;
    return originalOpen.call(this, method, url, ...rest);
  };
  XMLHttpRequest.prototype.send = function (...args) {
    this.addEventListener("load", function () {
      try {
        const url = this.__sycmExportUrl || this.responseURL;
        if (!interesting(url)) return;
        const text = typeof this.responseText === "string" ? this.responseText : "";
        try { publish("xhr", url, JSON.parse(text)); }
        catch { publish("xhr", url, text); }
      } catch (_) {}
    });
    return originalSend.apply(this, args);
  };
})();
