const state = {
  snapshot: null, rows: [], query: "", templateTextById: new Map(), templateOrder: [],
  templateFileName: "", authorizationMode: "", templateDifferences: [],
  confirmedDifferenceGroups: new Set()
};
const els = {
  headers: document.querySelector("#headers"),
  rows: document.querySelector("#rows"),
  meta: document.querySelector("#meta"),
  summary: document.querySelector("#summary"),
  notice: document.querySelector("#notice"),
  differencePanel: document.querySelector("#differencePanel"),
  differenceTitle: document.querySelector("#differenceTitle"),
  differenceList: document.querySelector("#differenceList"),
  selectAll: document.querySelector("#selectAll"),
  search: document.querySelector("#search"),
  reload: document.querySelector("#reload"),
  downloadTemplate: document.querySelector("#downloadTemplate"),
  uploadZone: document.querySelector("#uploadZone"),
  confirmDirect: document.querySelector("#confirmDirect"),
  uploadTemplate: document.querySelector("#uploadTemplate"),
  templateFile: document.querySelector("#templateFile"),
  uploadStatus: document.querySelector("#uploadStatus"),
  conditionStatus: document.querySelector("#conditionStatus"),
  exportFinal: document.querySelector("#exportFinal"),
  validation: document.querySelector("#validation")
};

const display = (value, key) => {
  if (value == null || value === "") return "";
  if (SycmDataModel.RATE_KEYS.has(key)) return `${(value * 100).toFixed(2)}%`;
  if (SycmDataModel.COUNT_KEYS.has(key)) return Number(value).toLocaleString("zh-CN");
  return String(value);
};
const mappingIdsForRow = (row) => [row.id, ...(row.mappingAliases || []), row.legacyId].filter(Boolean);
const templateTextForRow = (row) => {
  for (const id of mappingIdsForRow(row)) {
    const text = state.templateTextById.get(id);
    if (text) return text;
  }
  return null;
};
const setAuthorizationMode = (mode, message) => {
  state.authorizationMode = mode;
  const pendingDifferenceCount = state.templateDifferences.filter(
    (difference) => !state.confirmedDifferenceGroups.has(difference.groupKey)
  ).length;
  els.exportFinal.disabled = !mode || (mode === "template" && pendingDifferenceCount > 0);
  els.conditionStatus.textContent = message || "需先确认当前文案，或成功上传模板";
};
const invalidateAuthorization = () => {
  if (!state.authorizationMode) return;
  state.templateTextById.clear();
  state.templateOrder = [];
  state.templateFileName = "";
  state.templateDifferences = [];
  state.confirmedDifferenceGroups.clear();
  els.uploadZone.classList.remove("uploaded");
  els.uploadStatus.textContent = "A/B/C 已变更，请重新确认当前文案或重新上传模板";
  setAuthorizationMode("", "");
};
const groups = () => {
  const map = new Map();
  state.rows.forEach((row) => {
    const key = row.groupKey;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  });
  return map;
};
const visible = (row) => {
  const query = state.query.trim().toLowerCase();
  return !query || [row.structureName, row.itemName, row.description].some((value) => String(value || "").toLowerCase().includes(query));
};
const syncGlobalSelection = () => {
  const selected = state.rows.filter((row) => row.selected).length;
  els.selectAll.checked = selected === state.rows.length && state.rows.length > 0;
  els.selectAll.indeterminate = selected > 0 && selected < state.rows.length;
};
const setCustom = (row, key, value) => {
  invalidateAuthorization();
  if (key === "structureName") {
    state.rows.filter((item) => item.groupKey === row.groupKey).forEach((item) => {
      item.custom ||= {};
      item.custom.structureName = value;
    });
    return;
  }
  row.custom ||= {};
  row.custom[key] = value;
};
const inputCell = (row, key, groupStart) => {
  const td = document.createElement("td");
  td.className = "text";
  const input = document.createElement("input");
  input.type = "text";
  input.value = row.custom?.[key] || row[key] || "";
  input.disabled = !["structureName", "itemName", "description"].includes(key);
  input.dataset.rowId = row.id;
  input.dataset.key = key;
  if (key === "structureName") input.classList.add("group-name");
  if (key === "itemName" && !groupStart) input.classList.add("child-label");
  input.addEventListener("input", () => setCustom(row, key, input.value));
  if (key === "structureName") input.addEventListener("change", render);
  td.append(input);
  return td;
};
const differencesForGroup = (groupKey) =>
  state.templateDifferences.filter((difference) => difference.groupKey === groupKey);
const pendingDifferenceCount = () => state.templateDifferences.filter(
  (difference) => !state.confirmedDifferenceGroups.has(difference.groupKey)
).length;
const jumpToGroup = (groupKey) => {
  const target = document.querySelector(`[data-group-key="${CSS.escape(groupKey)}"]`);
  target?.scrollIntoView({ behavior: "smooth", block: "center" });
  target?.classList.add("difference-focus");
  window.setTimeout(() => target?.classList.remove("difference-focus"), 1800);
};
const confirmDifferenceGroup = (groupKey) => {
  state.confirmedDifferenceGroups.add(groupKey);
  const pending = pendingDifferenceCount();
  setAuthorizationMode("template", pending
    ? `还有 ${pending} 个差异模块待确认`
    : "全部结构差异已确认，可以下载最终数据表");
  render();
};
const renderDifferences = () => {
  const differences = state.templateDifferences;
  els.differencePanel.classList.toggle("hidden", !differences.length);
  els.differenceList.replaceChildren();
  if (!differences.length) return;
  const pending = pendingDifferenceCount();
  els.differenceTitle.textContent = `发现 ${differences.length} 个模块发生变化，${pending} 个待确认`;
  differences.forEach((difference) => {
    const card = document.createElement("article");
    card.className = "difference-card";
    if (state.confirmedDifferenceGroups.has(difference.groupKey)) card.classList.add("confirmed");
    const addedNames = difference.added.map((entry) => entry.itemName || "未命名内容");
    const removedNames = difference.removed.map((entry) => entry.itemName || "未命名内容");
    card.innerHTML = `
      <div class="difference-copy">
        <strong>${difference.moduleName}</strong>
        <span>模板 ${difference.templateCount} 行 → 当前页面 ${difference.pageCount} 行</span>
        ${addedNames.length ? `<small class="added-text">新增：${addedNames.join("、")}</small>` : ""}
        ${removedNames.length ? `<small class="removed-text">减少：${removedNames.join("、")}（不导出）</small>` : ""}
      </div>
      <div class="difference-actions"></div>`;
    const actions = card.querySelector(".difference-actions");
    const jump = document.createElement("button");
    jump.className = "compact-button jump-button";
    jump.textContent = "前往模块";
    jump.addEventListener("click", () => jumpToGroup(difference.groupKey));
    actions.append(jump);
    const confirm = document.createElement("button");
    confirm.className = "compact-button confirm-difference";
    confirm.textContent = state.confirmedDifferenceGroups.has(difference.groupKey) ? "已确认" : "确认此模块";
    confirm.disabled = state.confirmedDifferenceGroups.has(difference.groupKey);
    confirm.addEventListener("click", () => confirmDifferenceGroup(difference.groupKey));
    actions.append(confirm);
    els.differenceList.append(card);
  });
};
const render = () => {
  els.headers.innerHTML = `<th>选择</th>${SycmDataModel.HEADERS.map((header) => `<th>${header}</th>`).join("")}`;
  els.rows.replaceChildren();
  const fragment = document.createDocumentFragment();
  for (const [groupKey, groupRows] of groups()) {
    const name = groupRows[0]?.structureName || "未命名模块";
    const filtered = groupRows.filter(visible);
    if (!filtered.length) continue;
    const groupSelected = groupRows.filter((row) => row.selected).length;
    filtered.forEach((row, index) => {
      const tr = document.createElement("tr");
      tr.dataset.groupKey = groupKey;
      if (index === 0) tr.classList.add("group-start");
      if (differencesForGroup(groupKey).some((difference) =>
        difference.added.some((entry) => entry.row === row || entry.rowId === row.id)
      )) tr.classList.add("difference-added");
      const selectTd = document.createElement("td");
      if (index === 0) {
        const groupBox = document.createElement("input");
        groupBox.type = "checkbox";
        groupBox.checked = groupSelected === groupRows.length;
        groupBox.indeterminate = groupSelected > 0 && groupSelected < groupRows.length;
        groupBox.title = `选择“${name}”全部子模块`;
        groupBox.addEventListener("change", () => {
          groupRows.forEach((item) => { item.selected = groupBox.checked; });
          render();
        });
        selectTd.append(groupBox);
      }
      const rowBox = document.createElement("input");
      rowBox.type = "checkbox";
      rowBox.checked = row.selected;
      rowBox.title = "选择当前子模块";
      rowBox.addEventListener("change", () => { row.selected = rowBox.checked; render(); });
      selectTd.append(rowBox);
      if (row.warning) {
        const warning = document.createElement("span");
        warning.className = "warning";
        warning.title = row.warning;
        warning.textContent = " ⚠";
        selectTd.append(warning);
      }
      tr.append(selectTd);
      if (index === 0) {
        const groupCell = inputCell(row, "structureName", true);
        groupCell.rowSpan = filtered.length;
        groupCell.classList.add("merged-group-cell");
        tr.append(groupCell);
      }
      tr.append(inputCell(row, "itemName", index === 0));
      if (tr.classList.contains("difference-added")) {
        const badge = document.createElement("span");
        badge.className = "row-difference-badge added-badge";
        badge.textContent = "当前页面新增";
        tr.lastElementChild.append(badge);
      }
      tr.append(inputCell(row, "description", index === 0));
      SycmDataModel.KEYS.slice(3).forEach((key) => {
        const isModuleMetric = ["moduleClickUsers", "modulePayUsers", "moduleClickRate", "moduleConversionRate"].includes(key);
        if (isModuleMetric && index > 0) return;
        const td = document.createElement("td");
        td.textContent = state.templateOrder.length ? display(row[key], key) : "";
        if (isModuleMetric) {
          const moduleMetricCell = td;
          moduleMetricCell.rowSpan = filtered.length;
          moduleMetricCell.classList.add("merged-module-cell");
        }
        tr.append(td);
      });
      fragment.append(tr);
    });
    differencesForGroup(groupKey).forEach((difference) => {
      difference.removed.forEach((entry) => {
        const removedRow = document.createElement("tr");
        removedRow.className = "difference-removed";
        removedRow.dataset.groupKey = groupKey;
        const cell = document.createElement("td");
        cell.colSpan = SycmDataModel.HEADERS.length + 1;
        cell.textContent = `模板中“${entry.itemName || "未命名内容"}”在当前页面已减少，不进入预览和最终导出`;
        removedRow.append(cell);
        fragment.append(removedRow);
      });
    });
  }
  els.rows.append(fragment);
  renderDifferences();
  syncGlobalSelection();
  const selected = state.rows.filter((row) => row.selected).length;
  const warnings = state.rows.filter((row) => row.warning).length;
  els.summary.textContent = `共 ${state.rows.length} 行 · 已选 ${selected} 行 · A/B/C可自定义`;
  els.notice.classList.toggle("hidden", !warnings);
  els.notice.textContent = warnings ? `${warnings} 行模块名称或层级识别不完整。` : "";
};
const load = async () => {
  els.validation.textContent = "";
  const data = await chrome.storage.local.get("sycmExportSnapshot");
  state.snapshot = data.sycmExportSnapshot || null;
  let groupOrdinal = -1;
  let previousGroupIdentity = Symbol("first");
  state.rows = (state.snapshot?.rows || []).map((row) => {
    const templateText = templateTextForRow(row);
    return {
      ...row,
      groupKey: (() => {
      const groupIdentity = JSON.stringify([
        row.structureName,
        row.moduleClickUsers,
        row.modulePayUsers,
        row.moduleClickRate,
        row.moduleConversionRate
      ]);
      if (groupIdentity !== previousGroupIdentity) {
        groupOrdinal++;
        previousGroupIdentity = groupIdentity;
      }
      return `module-group-${groupOrdinal}`;
      })(),
      selected: row.selected !== false,
      custom: {
        structureName: templateText?.structureName || row.custom?.structureName || "",
        itemName: templateText?.itemName || row.custom?.itemName || "",
        description: templateText?.description || row.custom?.description || ""
      }
    };
  });
  els.meta.textContent = state.snapshot
    ? `${state.snapshot.shopName} · ${new Date(state.snapshot.capturedAt).toLocaleString("zh-CN")} · ${
      state.snapshot.audit
        ? `大模块 ${state.snapshot.audit.matchedBlocks}、子模块 ${state.snapshot.audit.includedPositions ?? state.snapshot.audit.matchedPositions}、当前页面定位 ${state.snapshot.audit.matchedPositions}、Excel ${state.snapshot.audit.excelRows} 行`
        : `捕获 ${state.snapshot.networkRecords || 0} 条接口响应`
    }`
    : "尚无采集结果，请返回目标页面点击插件进行采集";
  render();
};
const safeFileName = (name) => name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);
const timestamp = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
};

els.selectAll.addEventListener("change", () => {
  state.rows.forEach((row) => { row.selected = els.selectAll.checked; });
  render();
});
els.search.addEventListener("input", () => { state.query = els.search.value; render(); });
els.reload.addEventListener("click", load);
const fixedRow = (row, text = null, includeMetrics = true) => {
  const editableText = (key) => text
    ? String(text[key] ?? "").trim()
    : String(row.custom?.[key] || row[key] || "").trim();
  return [
    editableText("structureName"),
    editableText("itemName"),
    editableText("description"),
    ...SycmDataModel.KEYS.slice(3).map((key) => includeMetrics ? (row[key] ?? null) : null)
  ];
};
const validateFixedRows = (fixedRows) => {
  const headerInvariant = SycmDataModel.HEADERS.join("|") ===
    "店铺结构|模块内容|内容描述|点击人数|支付人数|点击率|引导支付转化率|模块点击人数|模块支付人数|模块点击率|模块转化率|UV";
  return headerInvariant && fixedRows.every((row) => row.length === 12);
};
els.downloadTemplate.addEventListener("click", async () => {
  const selected = state.rows.filter((row) => row.selected);
  const duplicateIds = state.snapshot?.audit?.duplicateStableRowIds || [];
  if (duplicateIds.length) {
    els.validation.textContent = `检测到 ${duplicateIds.length} 个重复模块映射ID，已阻止下载以避免文案错配`;
    els.validation.className = "error";
    return;
  }
  if (!selected.length) {
    els.validation.textContent = "请至少选择一行后再下载文案模板";
    els.validation.className = "error";
    return;
  }
  const templateRows = selected.map((row, index) => {
    const values = fixedRow(row, null, false);
    values[11] = index === 0 ? (row.uv ?? null) : { formula: "=$L$2" };
    return values;
  });
  const selectedGroups = new Map();
  selected.forEach((row) => {
    if (!selectedGroups.has(row.groupKey)) selectedGroups.set(row.groupKey, []);
    selectedGroups.get(row.groupKey).push(row);
  });
  const groupIndexes = new Map([...selectedGroups.keys()].map((key, index) => [key, index]));
  const itemIndexes = new Map();
  const mapping = selected.map((row, index) => {
    const itemIndex = itemIndexes.get(row.groupKey) || 0;
    itemIndexes.set(row.groupKey, itemIndex + 1);
    return {
      templateRow: index + 2,
      rowId: row.id,
      stableBlockId: row.stableBlockId || "",
      stablePositionId: row.stablePositionId || "",
      groupIndex: groupIndexes.get(row.groupKey),
      itemIndex,
      groupSize: selectedGroups.get(row.groupKey).length
    };
  });
  const shopName = safeFileName(state.snapshot?.shopName || "店铺");
  await SycmXlsxExporter.exportXlsx({
    headers: SycmDataModel.HEADERS,
    rows: templateRows,
    groupKeys: selected.map((row) => row.groupKey),
    mapping,
    fileName: `${shopName}_装修诊断_文案模板_${timestamp()}.xlsx`
  });
  els.validation.textContent = `已下载文案模板 ${templateRows.length} 行；请只修改 A、B、C 列后上传`;
  els.validation.className = "";
});
const acceptTemplate = async (file) => {
  if (!file) return;
  els.validation.textContent = "正在校验上传模板…";
  els.validation.className = "";
  try {
    const imported = await SycmXlsxExporter.importTemplate(file, SycmDataModel.HEADERS);
    const {
      resolved,
      differences,
      compatibilityCount: ordinalFallbackCount,
      missingGroups
    } = SycmTemplateMatcher.resolveTemplateRows({
      imported,
      currentRows: state.rows,
      mappingIdsForRow
    });
    state.templateTextById = new Map();
    state.templateDifferences = differences;
    state.confirmedDifferenceGroups = new Set();
    resolved.forEach(({ templateRow, currentRow }) => {
      state.templateTextById.set(templateRow.rowId, templateRow);
      if (currentRow) mappingIdsForRow(currentRow).forEach((id) => state.templateTextById.set(id, templateRow));
    });
    state.templateOrder = state.rows.filter((row) => row.selected).map((row) => row.id);
    state.templateFileName = file.name;
    const matched = resolved.filter(({ currentRow }) => currentRow).length;
    const missing = imported.length - matched;
    const missingGroupText = missingGroups.length
      ? `；涉及：${missingGroups.slice(0, 4).join("、")}${missingGroups.length > 4 ? "等" : ""}`
      : "";
    state.rows.forEach((row) => {
      const text = templateTextForRow(row);
      if (!text) return;
      row.custom = {
        structureName: text.structureName,
        itemName: text.itemName,
        description: text.description
      };
    });
    els.uploadZone.classList.add("uploaded");
    els.uploadStatus.textContent = `已上传：${file.name}；匹配 ${matched}/${imported.length} 行${
      ordinalFallbackCount ? `，兼容旧模板 ${ordinalFallbackCount} 行` : ""
    }${missing ? `，缺失 ${missing} 行` : ""}`;
    const changedGroups = differences.length;
    setAuthorizationMode(matched > 0 ? "template" : "", matched > 0
      ? (changedGroups
        ? `发现 ${changedGroups} 个结构差异模块，请逐个确认`
        : "已上传修改模板，可以下载最终数据表")
      : "");
    els.validation.textContent = changedGroups
      ? `模板上传成功；发现 ${changedGroups} 个模块与当前页面不同，请查看具体新增/减少内容并逐个确认`
      : (missing
        ? `模板上传成功，但有 ${missing} 行未匹配${missingGroupText}；已阻止跨模块错配`
        : `模板上传并匹配成功，共 ${matched} 行`);
    els.validation.className = changedGroups || missing ? "error" : "";
    render();
  } catch (error) {
    state.templateTextById.clear();
    state.templateOrder = [];
    state.templateFileName = "";
    state.templateDifferences = [];
    state.confirmedDifferenceGroups.clear();
    els.uploadZone.classList.remove("uploaded");
    setAuthorizationMode("", "");
    els.uploadStatus.textContent = "上传失败，请重新选择本插件下载的文案模板";
    els.validation.textContent = String(error?.message || error);
    els.validation.className = "error";
  }
};
els.confirmDirect.addEventListener("click", () => {
  const selected = state.rows.filter((row) => row.selected);
  if (!selected.length) {
    els.validation.textContent = "请至少选择一行后再确认当前文案";
    els.validation.className = "error";
    return;
  }
  state.templateTextById = new Map();
  selected.forEach((row) => {
    const text = {
      structureName: String(row.custom?.structureName || row.structureName || "").trim(),
      itemName: String(row.custom?.itemName || row.itemName || "").trim(),
      description: String(row.custom?.description || row.description || "").trim()
    };
    mappingIdsForRow(row).forEach((id) => state.templateTextById.set(id, text));
  });
  state.templateOrder = selected.map((row) => row.id);
  state.templateFileName = "";
  state.templateDifferences = [];
  state.confirmedDifferenceGroups.clear();
  els.uploadZone.classList.add("uploaded");
  els.uploadStatus.textContent = `已确认当前窗口 A/B/C 文案，共 ${selected.length} 行`;
  setAuthorizationMode("direct", "已确认当前文案，可以下载最终数据表");
  els.validation.textContent = `当前文案确认成功，共 ${selected.length} 行`;
  els.validation.className = "";
  render();
});
els.uploadTemplate.addEventListener("click", () => els.templateFile.click());
els.templateFile.addEventListener("change", () => acceptTemplate(els.templateFile.files?.[0]));
["dragenter", "dragover"].forEach((type) => els.uploadZone.addEventListener(type, (event) => {
  event.preventDefault();
  els.uploadZone.classList.add("dragover");
}));
["dragleave", "drop"].forEach((type) => els.uploadZone.addEventListener(type, (event) => {
  event.preventDefault();
  els.uploadZone.classList.remove("dragover");
}));
els.uploadZone.addEventListener("drop", (event) => acceptTemplate(event.dataTransfer?.files?.[0]));
els.exportFinal.addEventListener("click", async () => {
  if (!["direct", "template"].includes(state.authorizationMode)) {
    els.validation.textContent = "请先确认当前 A/B/C 文案，或成功上传修改后的模板";
    els.validation.className = "error";
    return;
  }
  els.exportFinal.disabled = true;
  els.validation.textContent = "正在从当前店铺预览重新抓取 D～L 数据…";
  els.validation.className = "";
  const refreshResult = await chrome.runtime.sendMessage({ type: "REFRESH_CURRENT_DIAGNOSTIC" });
  if (!refreshResult?.ok) {
    els.exportFinal.disabled = false;
    els.validation.textContent = `无法读取最新页面数据：${refreshResult?.error || "未知错误"}`;
    els.validation.className = "error";
    return;
  }
  await load();
  els.exportFinal.disabled = false;
  const currentById = new Map(state.rows.flatMap((row) =>
    mappingIdsForRow(row).map((id) => [id, row])
  ));
  const matchedRows = state.templateOrder.map((id) => currentById.get(id)).filter(Boolean);
  const errors = SycmDataModel.validateRows(matchedRows);
  if (errors.length) {
    els.validation.textContent = errors.slice(0, 3).join("；");
    els.validation.className = "error";
    return;
  }
  const fixedRows = matchedRows.map((row) => fixedRow(
    row,
    templateTextForRow(row),
    true
  ));
  if (!validateFixedRows(fixedRows)) {
    els.validation.textContent = "A～L 固定列映射校验失败，已阻止导出";
    els.validation.className = "error";
    return;
  }
  els.validation.textContent = "校验通过，正在生成 Excel…";
  els.validation.className = "";
  const shopName = safeFileName(state.snapshot?.shopName || "店铺");
  await SycmXlsxExporter.exportXlsx({
    headers: SycmDataModel.HEADERS,
    rows: fixedRows,
    groupKeys: matchedRows.map((row) => row.groupKey),
    fileName: `${shopName}_装修诊断_最终数据表_${timestamp()}.xlsx`
  });
  els.validation.textContent = `已导出成品 ${fixedRows.length} 行；A、H～K 已按大模块合并`;
});

load();
