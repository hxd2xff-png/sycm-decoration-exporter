(function (root) {
  const parseJsonText = (value) => {
    if (!value) return null;
    try { return JSON.parse(value); } catch (_) { return value; }
  };
  const readNode = (documentLike, selector) => documentLike?.querySelector?.(selector)?.textContent || "";
  const readToolsPageGlobals = (documentLike = document) => ({
    pageinfo: parseJsonText(readNode(documentLike, ".gmpageinfo")),
    globalData: parseJsonText(readNode(documentLike, "#crx")),
    globalInfo: parseJsonText(readNode(documentLike, "#crx-info")),
    tokenValue: readNode(documentLike, "#detoken"),
    cookie: String(documentLike?.cookie || "")
  });
  const createPageSnapshot = (rawToolsData, existingPageData) => ({
    ...(existingPageData || {}),
    toolsPageData: { ...(rawToolsData || {}) },
    toolsSnapshotVersion: 1
  });
  root.SycmToolsCompat = { readToolsPageGlobals, createPageSnapshot };
})(globalThis);
