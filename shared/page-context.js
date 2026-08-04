(() => {
  const CONTEXT_FIELDS = ["pageId", "shopId", "pageType", "dateRange", "dateType", "recodeDate"];
  const PARAM_ALIASES = {
    pageId: ["pageId"],
    shopId: ["shopId", "sellerId", "userId"],
    pageType: ["pageType"],
    dateRange: ["dateRange"],
    dateType: ["dateType"],
    recodeDate: ["recodeDate", "recordDate"]
  };
  const clean = (value) => String(value ?? "").trim();
  const diagnosticPageContext = (source) => {
    if (source && typeof source === "object" && !(source instanceof URL)) {
      return Object.fromEntries(CONTEXT_FIELDS.map((field) => [field, clean(source[field])]));
    }
    let url;
    try { url = new URL(String(source || ""), "https://market.m.taobao.com/"); }
    catch { return Object.fromEntries(CONTEXT_FIELDS.map((field) => [field, ""])); }
    return Object.fromEntries(CONTEXT_FIELDS.map((field) => {
      const value = PARAM_ALIASES[field]
        .map((name) => url.searchParams.get(name))
        .find((candidate) => clean(candidate));
      return [field, clean(value)];
    }));
  };
  const mergeDiagnosticContexts = (...sources) => {
    const merged = Object.fromEntries(CONTEXT_FIELDS.map((field) => [field, ""]));
    sources.filter(Boolean).forEach((source) => {
      const normalized = diagnosticPageContext(source);
      CONTEXT_FIELDS.forEach((field) => {
        if (normalized[field]) merged[field] = normalized[field];
      });
    });
    return merged;
  };
  const contextsMatch = (actualSource, expectedSource) => {
    const actual = diagnosticPageContext(actualSource);
    const expected = diagnosticPageContext(expectedSource);
    return CONTEXT_FIELDS.every((field) => !expected[field] || actual[field] === expected[field]);
  };
  const matchesDiagnosticContext = (tabUrl, expected) =>
    contextsMatch(diagnosticPageContext(tabUrl), expected);

  globalThis.SycmPageContext = {
    CONTEXT_FIELDS,
    diagnosticPageContext,
    mergeDiagnosticContexts,
    contextsMatch,
    matchesDiagnosticContext
  };
})();
