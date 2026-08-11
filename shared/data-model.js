(() => {
  const HEADERS = [
    "店铺结构", "模块内容", "内容描述", "点击人数", "支付人数", "点击率",
    "引导支付转化率", "模块点击人数", "模块支付人数", "模块点击率", "模块转化率", "UV"
  ];
  const KEYS = [
    "structureName", "itemName", "description", "itemClickUsers", "itemPayUsers",
    "itemClickRate", "itemPayConversionRate", "moduleClickUsers", "modulePayUsers",
    "moduleClickRate", "moduleConversionRate", "uv"
  ];
  const COUNT_KEYS = new Set(["itemClickUsers", "itemPayUsers", "moduleClickUsers", "modulePayUsers", "uv"]);
  const RATE_KEYS = new Set(["itemClickRate", "itemPayConversionRate", "moduleClickRate", "moduleConversionRate"]);

  const ALIASES = {
    structureName: ["structureName", "shopStructure", "moduleGroupName", "blockName", "模块名称", "店铺结构"],
    itemName: ["itemName", "subModuleName", "contentName", "moduleContent", "模块内容", "子模块名称"],
    description: ["description", "contentDescription", "itemDesc", "title", "内容描述", "商品名称"],
    itemClickUsers: ["itemClickUsers", "clickUserCnt", "clickUv", "clickUsers", "点击人数"],
    itemPayUsers: ["itemPayUsers", "payUserCnt", "payUv", "payUsers", "支付人数"],
    itemClickRate: ["itemClickRate", "clickRate", "ctr", "点击率"],
    itemPayConversionRate: ["itemPayConversionRate", "guidePayRate", "payConversionRate", "引导支付转化率"],
    moduleClickUsers: ["moduleClickUsers", "moduleClickUv", "blockClickUsers", "模块点击人数"],
    modulePayUsers: ["modulePayUsers", "modulePayUv", "blockPayUsers", "模块支付人数"],
    moduleClickRate: ["moduleClickRate", "blockClickRate", "模块点击率"],
    moduleConversionRate: ["moduleConversionRate", "blockConversionRate", "模块转化率"],
    uv: ["uv", "UV", "shopUv", "shopUV", "visitorCount", "访客数", "店铺访客数"]
  };

  const text = (value) => value == null ? "" : String(value).trim();
  const number = (value, rate = false) => {
    if (value == null || value === "") return null;
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    const raw = String(value).trim().replace(/,/g, "");
    const percent = raw.endsWith("%");
    const parsed = Number(raw.replace("%", ""));
    if (!Number.isFinite(parsed)) return null;
    if (percent) return parsed / 100;
    if (rate && parsed > 1 && parsed <= 100) return parsed / 100;
    return parsed;
  };
  const first = (obj, key) => {
    for (const alias of ALIASES[key]) {
      if (Object.prototype.hasOwnProperty.call(obj, alias) && obj[alias] !== "" && obj[alias] != null) {
        return obj[alias];
      }
    }
    return null;
  };
  const deriveConversion = (payUsers, clickUsers) => {
    if (payUsers == null || clickUsers == null) return null;
    if (clickUsers > 0) return payUsers / clickUsers;
    if (clickUsers === 0 && payUsers === 0) return 0;
    return null;
  };
  const stableId = (parts) => {
    let hash = 2166136261;
    const input = parts.join("|");
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return `m_${(hash >>> 0).toString(16)}`;
  };
  const normalizeRow = (obj, context = {}) => {
    const structureName = text(first(obj, "structureName") ?? context.structureName);
    const itemName = text(first(obj, "itemName") ?? context.itemName);
    const description = text(first(obj, "description") ?? context.description);
    const row = {
      id: stableId([structureName, itemName, description, context.index ?? ""]),
      selected: true,
      source: context.source || "network",
      warning: "",
      structureName,
      itemName,
      description
    };
    for (const key of KEYS.slice(3)) row[key] = number(first(obj, key), RATE_KEYS.has(key));
    if (row.itemClickRate == null && row.itemClickUsers != null && row.uv) row.itemClickRate = row.itemClickUsers / row.uv;
    if (row.itemPayConversionRate == null && row.itemPayUsers != null && row.itemClickUsers) {
      row.itemPayConversionRate = row.itemPayUsers / row.itemClickUsers;
    }
    if (row.moduleClickRate == null && row.moduleClickUsers != null && row.uv) row.moduleClickRate = row.moduleClickUsers / row.uv;
    if (row.moduleConversionRate == null && row.modulePayUsers != null && row.moduleClickUsers) {
      row.moduleConversionRate = row.modulePayUsers / row.moduleClickUsers;
    }
    // 导出固定 D～L 指标列：接口未返回、无法计算或真实为 0 时，统一显示为数值 0。
    // 在此处兜底，确保页面预览、模板回填和最终 Excel 使用同一口径。
    for (const key of KEYS.slice(3)) {
      if (row[key] == null) row[key] = 0;
    }
    if (!structureName || !itemName) row.warning = "模块层级名称不完整，请在导出前确认文案";
    return row;
  };
  const scoreObject = (obj) => {
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) return 0;
    let score = 0;
    for (const key of KEYS) if (first(obj, key) != null) score++;
    return score;
  };
  const extractRows = (payload, source = "network") => {
    const rows = [];
    const seen = new WeakSet();
    const walk = (value, context = {}, depth = 0) => {
      if (depth > 14 || value == null || typeof value !== "object") return;
      if (seen.has(value)) return;
      seen.add(value);
      if (Array.isArray(value)) {
        value.forEach((entry, index) => walk(entry, { ...context, index }, depth + 1));
        return;
      }
      const nextContext = {
        ...context,
        structureName: text(first(value, "structureName") ?? context.structureName),
        itemName: text(first(value, "itemName") ?? context.itemName),
        source
      };
      if (scoreObject(value) >= 3 && (first(value, "itemClickUsers") != null || first(value, "moduleClickUsers") != null)) {
        rows.push(normalizeRow(value, nextContext));
      }
      Object.values(value).forEach((entry) => walk(entry, nextContext, depth + 1));
    };
    walk(payload);
    return dedupe(rows);
  };
  const dedupe = (rows) => {
    const map = new Map();
    rows.forEach((row) => {
      const key = [row.structureName, row.itemName, row.description].join("|");
      const previous = map.get(key);
      if (!previous || metricCount(row) > metricCount(previous)) map.set(key, row);
    });
    return [...map.values()];
  };
  const metricCount = (row) => KEYS.slice(3).reduce((sum, key) => sum + (row[key] != null ? 1 : 0), 0);
  const validateRows = (rows) => {
    const errors = [];
    if (!Array.isArray(rows) || !rows.length) errors.push("没有可导出的数据");
    rows.forEach((row, index) => {
      for (const key of COUNT_KEYS) {
        const value = row[key];
        if (value != null && (!Number.isFinite(value) || value < 0 || !Number.isInteger(value))) {
          errors.push(`第 ${index + 2} 行 ${HEADERS[KEYS.indexOf(key)]} 必须是非负整数或空值`);
        }
      }
      for (const key of RATE_KEYS) {
        const value = row[key];
        if (value != null && (!Number.isFinite(value) || value < 0)) {
          errors.push(`第 ${index + 2} 行 ${HEADERS[KEYS.indexOf(key)]} 必须是百分比数值或空值`);
        }
      }
    });
    return errors;
  };
  const toFixedRow = (row, editEnabled) => KEYS.map((key) => {
    if (editEnabled && ["structureName", "itemName", "description"].includes(key)) {
      const custom = text(row.custom?.[key]);
      return custom || row[key];
    }
    return row[key] ?? null;
  });

  globalThis.SycmDataModel = {
    HEADERS, KEYS, COUNT_KEYS, RATE_KEYS, normalizeRow, extractRows, dedupe, validateRows, toFixedRow, stableId,
    deriveConversion
  };
})();
