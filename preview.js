const state = {
  snapshot: null, rows: [], query: "", templateTextById: new Map(), templateOrder: [],
  templateFileName: "", authorizationMode: "", templateDifferences: [],
  confirmedDifferenceGroups: new Set(), templateMatchedCount: 0, authorizedCapture: null,
  draftPolicy: SycmCarouselPolicy.normalize(SycmCarouselPolicy.DEFAULT),
  confirmedPolicy: SycmCarouselPolicy.normalize(SycmCarouselPolicy.DEFAULT),
  policyPending: false,
  policyRefreshToken: 0,
  policyBusy: false,
  policyInitialized: false,
  templatePolicyLocked: false
  ,multiHotspotBlockIds: new Set()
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
  carouselPolicy: document.querySelector("#carouselPolicy"),
  mergeTouchpoints: document.querySelector("#mergeTouchpoints"),
  standaloneTouchpoints: document.querySelector("#standaloneTouchpoints"),
  confirmCarouselPolicy: document.querySelector("#confirmCarouselPolicy"),
  unlockCarouselPolicy: document.querySelector("#unlockCarouselPolicy"),
  carouselPolicyStatus: document.querySelector("#carouselPolicyStatus"),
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
  const policyGate = SycmPreviewState.policyGate({
    pending: state.policyPending,
    busy: state.policyBusy
  });
  const pendingDifferenceCount = state.templateDifferences.filter(
    (difference) => !state.confirmedDifferenceGroups.has(difference.groupKey)
  ).length;
  state.authorizationMode = mode === "template" && state.templateMatchedCount <= 0 ? "" : mode;
  const templateReady = state.authorizationMode !== "template" ||
    SycmPreviewState.canAuthorizeTemplate({
      matched: state.templateMatchedCount,
      pending: pendingDifferenceCount
    });
  els.downloadTemplate.disabled = policyGate.blocked;
  els.confirmDirect.disabled = policyGate.blocked;
  els.exportFinal.disabled = policyGate.blocked || !state.authorizationMode || !templateReady;
  els.conditionStatus.textContent = policyGate.message || message || "需先确认当前文案，或成功上传模板";
};
const updatePolicyUi = () => {
  const policy = SycmCarouselPolicy.normalize(state.draftPolicy);
  const isDefault = SycmCarouselPolicy.isDefault(policy);
  els.mergeTouchpoints.checked = policy.mergeTouchpoints;
  els.standaloneTouchpoints.checked = policy.standaloneTouchpoints;
  els.standaloneTouchpoints.disabled =
    state.templatePolicyLocked || policy.mergeTouchpoints || state.policyBusy;
  els.mergeTouchpoints.disabled = state.templatePolicyLocked || state.policyBusy;
  els.carouselPolicy.classList.toggle("pending", state.policyPending);
  els.confirmCarouselPolicy.disabled =
    state.templatePolicyLocked || !state.policyPending || state.policyBusy;
  els.unlockCarouselPolicy.classList.toggle("hidden", !state.templatePolicyLocked);
  els.confirmCarouselPolicy.textContent = state.policyPending
    ? "确认当前口径"
    : (state.templatePolicyLocked
      ? "已按上传模板锁定"
      : (isDefault ? "当前为默认口径" : "当前口径已确认"));
  els.carouselPolicyStatus.textContent = state.policyBusy
    ? "正在按当前选择重新计算模块与行数…"
    : (state.templatePolicyLocked
      ? "已采用上传模板保存的轮播口径；结构新增或减少仍会提醒"
      : (state.policyPending
      ? "设置已修改，待确认；模板和数据生成暂不可用"
      : (isDefault ? "默认口径已生效，无需确认" : "当前非默认口径已确认并生效")));
  const existingStatus = els.conditionStatus.textContent.includes("轮播数据口径")
    ? ""
    : els.conditionStatus.textContent;
  setAuthorizationMode(state.authorizationMode, existingStatus);
};
const invalidateAuthorization = () => {
  if (!state.authorizationMode) return;
  state.templateTextById.clear();
  state.templateOrder = [];
  state.templateFileName = "";
  state.templateDifferences = [];
  state.confirmedDifferenceGroups.clear();
  state.templateMatchedCount = 0;
  state.authorizedCapture = null;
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
  input.value = SycmPreviewState.editableValue(row, key);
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
  setAuthorizationMode(state.authorizationMode, pending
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
    const copy = document.createElement("div");
    copy.className = "difference-copy";
    const moduleName = document.createElement("strong");
    moduleName.textContent = difference.moduleName;
    const counts = document.createElement("span");
    counts.textContent = `模板 ${difference.templateCount} 行 → 当前页面 ${difference.pageCount} 行`;
    copy.append(moduleName, counts);
    if (addedNames.length) {
      const added = document.createElement("small");
      added.className = "added-text";
      added.textContent = `新增：${addedNames.join("、")}`;
      copy.append(added);
    }
    if (removedNames.length) {
      const removed = document.createElement("small");
      removed.className = "removed-text";
      removed.textContent = `减少：${removedNames.join("、")}（不导出）`;
      copy.append(removed);
    }
    const actions = document.createElement("div");
    actions.className = "difference-actions";
    card.append(copy, actions);
    const jump = document.createElement("button");
    jump.className = "compact-button jump-button";
    jump.textContent = "前往模块";
    const hasCurrentModule = state.rows.some((row) => row.groupKey === difference.groupKey);
    jump.disabled = !hasCurrentModule;
    jump.title = hasCurrentModule ? "前往当前页面对应模块" : "该模块已从当前页面删除，无法定位";
    if (hasCurrentModule) jump.addEventListener("click", () => jumpToGroup(difference.groupKey));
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
          invalidateAuthorization();
          groupRows.forEach((item) => { item.selected = groupBox.checked; });
          render();
        });
        selectTd.append(groupBox);
      }
      const rowBox = document.createElement("input");
      rowBox.type = "checkbox";
      rowBox.checked = row.selected;
      rowBox.title = "选择当前子模块";
      rowBox.addEventListener("change", () => {
        invalidateAuthorization();
        row.selected = rowBox.checked;
        render();
      });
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
        const hotspotToggle = document.createElement("label");
        hotspotToggle.className = "module-hotspot-toggle";
        const hotspotBox = document.createElement("input");
        hotspotBox.type = "checkbox";
        const stableBlockId = String(groupRows[0]?.stableBlockId || groupKey);
        hotspotBox.checked = state.multiHotspotBlockIds.has(stableBlockId);
        hotspotBox.disabled = state.policyBusy;
        hotspotBox.addEventListener("change", async () => {
          if (hotspotBox.checked) state.multiHotspotBlockIds.add(stableBlockId);
          else state.multiHotspotBlockIds.delete(stableBlockId);
          await refreshForPolicy(state.confirmedPolicy);
        });
        hotspotToggle.append(hotspotBox, document.createTextNode(" 多热区是否展示"));
        groupCell.append(hotspotToggle);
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
        const isModuleMetric = ["moduleClickUsers", "modulePayUsers", "moduleClickRate", "moduleConversionRate", "moduleGuidePayAmount"].includes(key);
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
  const missingApiRows = state.rows.filter((row) => row.warningCode === "missing-api-data").length;
  els.summary.textContent = `共 ${state.rows.length} 行 · 已选 ${selected} 行 · A/B/C可自定义`;
  els.notice.classList.toggle("hidden", !warnings);
  els.notice.textContent = missingApiRows
    ? `${missingApiRows} 行对应的页面模块在当前统计日期接口无数据，D～K 保持空白。`
    : (warnings ? `${warnings} 行模块名称或层级识别不完整。` : "");
};
const load = async (previousSelection = null) => {
  els.validation.textContent = "";
  const data = await chrome.storage.local.get("sycmExportSnapshot");
  state.snapshot = data.sycmExportSnapshot || null;
  state.multiHotspotBlockIds = new Set(
    (state.snapshot?.audit?.multiHotspotBlocks || []).map(String)
  );
  if (!state.policyInitialized) {
    const snapshotPolicy = state.snapshot?.audit?.carouselPolicy;
    if (snapshotPolicy) {
      state.draftPolicy = SycmCarouselPolicy.normalize(snapshotPolicy);
      state.confirmedPolicy = SycmCarouselPolicy.normalize(snapshotPolicy);
    }
    state.policyInitialized = true;
    updatePolicyUi();
  }
  state.rows = SycmPreviewState.restoreSelection(SycmPreviewState.groupRows((state.snapshot?.rows || []).map((row) => {
    const templateText = templateTextForRow(row);
    return {
      ...row,
      selected: row.selected !== false,
      custom: {
        structureName: templateText
          ? String(templateText.structureName ?? "")
          : SycmPreviewState.editableValue({ ...row, custom: row.custom || {} }, "structureName"),
        itemName: templateText
          ? String(templateText.itemName ?? "")
          : SycmPreviewState.editableValue({ ...row, custom: row.custom || {} }, "itemName"),
        description: templateText
          ? String(templateText.description ?? "")
          : SycmPreviewState.editableValue({ ...row, custom: row.custom || {} }, "description")
      }
    };
  })), previousSelection);
  els.meta.textContent = state.snapshot
    ? `${state.snapshot.shopName} · ${new Date(state.snapshot.capturedAt).toLocaleString("zh-CN")} · ${
      state.snapshot.audit
        ? `大模块 ${state.snapshot.audit.matchedBlocks}、子模块 ${state.snapshot.audit.includedPositions ?? state.snapshot.audit.matchedPositions}、当前页面定位 ${state.snapshot.audit.matchedPositions}、Excel ${state.snapshot.audit.excelRows} 行`
        : `捕获 ${state.snapshot.networkRecords || 0} 条接口响应`
    }`
    : "尚无采集结果，请返回目标页面点击插件进行采集";
  render();
};
const refreshForPolicy = async (policy) => {
  const token = ++state.policyRefreshToken;
  const previousSelection = SycmPreviewState.captureSelection(state.rows);
  state.policyBusy = true;
  updatePolicyUi();
  try {
    const result = await chrome.runtime.sendMessage({
      type: "REFRESH_CURRENT_DIAGNOSTIC",
      carouselPolicy: SycmCarouselPolicy.normalize(policy),
      multiHotspotBlockIds: [...state.multiHotspotBlockIds],
      pageContext: state.snapshot?.pageContext || null
    });
    if (!result?.ok) throw new Error(result?.error || "页面数据重新读取失败");
    if (result.pageStructureComplete === false) {
      throw new Error(`页面仍有 ${result.unstableModuleIds?.length || 0} 个大模块未加载稳定，已阻止生成不完整表格`);
    }
    if (token !== state.policyRefreshToken) return;
    await load(previousSelection);
  } catch (error) {
    if (token !== state.policyRefreshToken) return;
    els.validation.textContent = String(error?.message || error);
    els.validation.className = "error";
  } finally {
    if (token === state.policyRefreshToken) {
      state.policyBusy = false;
      updatePolicyUi();
    }
  }
};
const applyDraftPolicy = async () => {
  if (state.templatePolicyLocked) {
    updatePolicyUi();
    return;
  }
  state.draftPolicy = SycmCarouselPolicy.normalize({
    mergeTouchpoints: els.mergeTouchpoints.checked,
    standaloneTouchpoints: els.standaloneTouchpoints.checked
  });
  if (SycmCarouselPolicy.isDefault(state.draftPolicy)) {
    const changed = !SycmCarouselPolicy.equals(state.confirmedPolicy, state.draftPolicy);
    state.confirmedPolicy = SycmCarouselPolicy.normalize(state.draftPolicy);
    state.policyPending = false;
    if (changed) invalidateAuthorization();
  } else {
    state.policyPending = !SycmCarouselPolicy.equals(state.draftPolicy, state.confirmedPolicy);
  }
  updatePolicyUi();
  await refreshForPolicy(state.draftPolicy);
};
const safeFileName = (name) => name.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80);
const timestamp = () => {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}`;
};

els.selectAll.addEventListener("change", () => {
  invalidateAuthorization();
  state.rows.forEach((row) => { row.selected = els.selectAll.checked; });
  render();
});
els.search.addEventListener("input", () => { state.query = els.search.value; render(); });
els.reload.addEventListener("click", async () => {
  invalidateAuthorization();
  await refreshForPolicy(state.policyPending ? state.draftPolicy : state.confirmedPolicy);
});
els.mergeTouchpoints.addEventListener("change", applyDraftPolicy);
els.standaloneTouchpoints.addEventListener("change", applyDraftPolicy);
els.confirmCarouselPolicy.addEventListener("click", async () => {
  if (!state.policyPending || state.policyBusy) return;
  state.confirmedPolicy = SycmCarouselPolicy.normalize(state.draftPolicy);
  state.policyPending = false;
  invalidateAuthorization();
  updatePolicyUi();
  await refreshForPolicy(state.confirmedPolicy);
  els.validation.textContent = "轮播数据口径已确认；表格和后续模板将按当前口径生成";
  els.validation.className = "";
});
els.unlockCarouselPolicy.addEventListener("click", () => {
  state.templatePolicyLocked = false;
  invalidateAuthorization();
  updatePolicyUi();
  els.uploadStatus.textContent = "已解除模板轮播口径；请重新确认 A/B/C 或重新上传模板";
  els.validation.textContent = "模板口径已解除，当前模板授权已失效";
  els.validation.className = "error";
});
const fixedRow = (row, text = null, includeMetrics = true) => {
  const editableText = (key) => text
    ? String(text[key] ?? "").trim()
    : SycmPreviewState.editableValue(row, key).trim();
  return [
    editableText("structureName"),
    editableText("itemName"),
    editableText("description"),
    ...SycmDataModel.KEYS.slice(3).map((key) => includeMetrics ? (row[key] ?? null) : null)
  ];
};
const validateFixedRows = (fixedRows) => {
  const headerInvariant = SycmDataModel.HEADERS.join("|") ===
    "店铺结构|模块内容|内容描述|点击人数|支付人数|点击率|引导支付转化率|模块点击人数|模块支付人数|模块点击率|模块转化率|引导支付金额|UV";
  return headerInvariant && fixedRows.every((row) => row.length === 13);
};
els.downloadTemplate.addEventListener("click", async () => {
  if (state.policyPending || state.policyBusy) {
    els.validation.textContent = "轮播数据口径已修改，请先确认当前口径";
    els.validation.className = "error";
    return;
  }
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
    values[12] = index === 0 ? (row.uv ?? null) : { formula: "=$M$2" };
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
  try {
    await SycmXlsxExporter.exportXlsx({
      headers: SycmDataModel.HEADERS,
      rows: templateRows,
      groupKeys: selected.map((row) => row.groupKey),
      mapping,
      metadata: { carouselPolicy: state.confirmedPolicy },
      fileName: `${shopName}_装修诊断_文案模板_${timestamp()}.xlsx`
    });
    els.validation.textContent = `已下载文案模板 ${templateRows.length} 行；请只修改 A、B、C 列后上传`;
    els.validation.className = "";
  } catch (error) {
    els.validation.textContent = `文案模板生成失败：${String(error?.message || error)}`;
    els.validation.className = "error";
  }
});
const acceptTemplate = async (file) => {
  if (!file) return;
  els.validation.textContent = "正在校验上传模板…";
  els.validation.className = "";
  try {
    const imported = await SycmXlsxExporter.importTemplate(file, SycmDataModel.HEADERS);
    if (imported.carouselPolicy) {
      const templatePolicy = SycmCarouselPolicy.normalize(imported.carouselPolicy);
      state.templatePolicyLocked = false;
      state.draftPolicy = templatePolicy;
      state.confirmedPolicy = templatePolicy;
      state.policyPending = false;
      updatePolicyUi();
      await refreshForPolicy(templatePolicy);
    }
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
    SycmPreviewState.applyTemplateSelection(state.rows, resolved);
    state.templateOrder = state.rows.filter((row) => row.selected).map((row) => row.id);
    state.templateFileName = file.name;
    const matched = resolved.filter(({ currentRow }) => currentRow).length;
    state.templatePolicyLocked = matched > 0;
    state.templateMatchedCount = matched;
    state.authorizedCapture = SycmPreviewState.captureRows(state.rows);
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
    state.templatePolicyLocked = false;
    state.templateTextById.clear();
    state.templateOrder = [];
    state.templateFileName = "";
    state.templateDifferences = [];
    state.confirmedDifferenceGroups.clear();
    state.templateMatchedCount = 0;
    state.authorizedCapture = null;
    els.uploadZone.classList.remove("uploaded");
    setAuthorizationMode("", "");
    updatePolicyUi();
    els.uploadStatus.textContent = "上传失败，请重新选择本插件下载的文案模板";
    els.validation.textContent = String(error?.message || error);
    els.validation.className = "error";
  }
};
els.confirmDirect.addEventListener("click", () => {
  if (state.policyPending || state.policyBusy) {
    els.validation.textContent = "轮播数据口径已修改，请先确认当前口径";
    els.validation.className = "error";
    return;
  }
  const selected = state.rows.filter((row) => row.selected);
  if (!selected.length) {
    els.validation.textContent = "请至少选择一行后再确认当前文案";
    els.validation.className = "error";
    return;
  }
  state.templateTextById = new Map();
  selected.forEach((row) => {
    const text = {
      structureName: SycmPreviewState.editableValue(row, "structureName").trim(),
      itemName: SycmPreviewState.editableValue(row, "itemName").trim(),
      description: SycmPreviewState.editableValue(row, "description").trim()
    };
    mappingIdsForRow(row).forEach((id) => state.templateTextById.set(id, text));
  });
  state.templateOrder = selected.map((row) => row.id);
  state.templateFileName = "";
  state.templateDifferences = [];
  state.confirmedDifferenceGroups.clear();
  state.templateMatchedCount = 0;
  state.authorizedCapture = SycmPreviewState.captureRows(state.rows);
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
  if (state.policyPending || state.policyBusy) {
    els.validation.textContent = "轮播数据口径已修改，请先确认当前口径";
    els.validation.className = "error";
    return;
  }
  if (!["direct", "template"].includes(state.authorizationMode)) {
    els.validation.textContent = "请先确认当前 A/B/C 文案，或成功上传修改后的模板";
    els.validation.className = "error";
    return;
  }
  const capture = state.authorizedCapture;
  try {
    els.exportFinal.disabled = true;
    els.validation.textContent = "正在从当前店铺预览重新抓取 D～M 数据…";
    els.validation.className = "";
    const refreshResult = await chrome.runtime.sendMessage({
      type: "REFRESH_CURRENT_DIAGNOSTIC",
      carouselPolicy: state.confirmedPolicy,
      multiHotspotBlockIds: [...state.multiHotspotBlockIds],
      pageContext: state.snapshot?.pageContext || null
    });
    if (!refreshResult?.ok) throw new Error(refreshResult?.error || "未知错误");
    if (refreshResult.pageStructureComplete === false) {
      throw new Error(`页面仍有 ${refreshResult.unstableModuleIds?.length || 0} 个大模块未加载稳定，已阻止导出`);
    }
    await load();
    if (state.snapshot?.audit?.carouselPolicy &&
        !SycmCarouselPolicy.equals(state.snapshot.audit.carouselPolicy, state.confirmedPolicy)) {
      throw new Error("页面返回的轮播数据口径与当前确认口径不一致，已阻止导出");
    }
    const comparison = SycmPreviewState.compareCapture(capture, state.rows);
    if (!comparison.ok) {
      const details = [
        ...comparison.added.map((entry) => `新增“${entry.label}”`),
        ...comparison.removed.map((entry) => `减少“${entry.label}”`),
        ...comparison.moved.map((entry) => `移动“${entry.label}”`),
        ...(comparison.reordered ? ["模块或内容顺序变化"] : [])
      ];
      invalidateAuthorization();
      render();
      throw new Error(`页面结构已变化：${details.slice(0, 6).join("、")}。请重新确认文案或上传模板`);
    }
    const selectedIds = new Set(capture?.selectedIds || []);
    state.rows.forEach((row) => {
      row.selected = selectedIds.has(SycmPreviewState.rowIdentity(row));
    });
    const currentByIdentity = new Map(state.rows.map((row) => [
      SycmPreviewState.rowIdentity(row),
      row
    ]));
    const matchedRows = (capture?.selectedIds || []).map((id) => currentByIdentity.get(id));
    if (matchedRows.some((row) => !row) || matchedRows.length !== (capture?.selectedIds || []).length) {
      invalidateAuthorization();
      throw new Error("页面数据与确认时不一致，请重新确认后再导出");
    }
    const errors = SycmDataModel.validateRows(matchedRows);
    if (errors.length) throw new Error(errors.slice(0, 3).join("；"));
    const fixedRows = matchedRows.map((row) => fixedRow(
      row,
      templateTextForRow(row),
      true
    ));
    if (!validateFixedRows(fixedRows)) {
      throw new Error("A～M 固定列映射校验失败，已阻止导出");
    }
    els.validation.textContent = "校验通过，正在生成 Excel…";
    const shopName = safeFileName(state.snapshot?.shopName || "店铺");
    await SycmXlsxExporter.exportXlsx({
      headers: SycmDataModel.HEADERS,
      rows: fixedRows,
      groupKeys: matchedRows.map((row) => row.groupKey),
      metadata: { carouselPolicy: state.confirmedPolicy },
      fileName: `${shopName}_装修诊断_最终数据表_${timestamp()}.xlsx`
    });
    els.validation.textContent = `已导出成品 ${fixedRows.length} 行；A、H～L 已按大模块合并`;
    els.validation.className = "";
  } catch (error) {
    els.validation.textContent = String(error?.message || error);
    els.validation.className = "error";
  } finally {
    setAuthorizationMode(state.authorizationMode, els.conditionStatus.textContent);
  }
});

updatePolicyUi();
load();
