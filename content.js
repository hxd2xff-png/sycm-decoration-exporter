(() => {
  const CONTENT_VERSION = "2.6.19";
  const TOOLBAR_ID = "sycm-decoration-exporter-toolbar";
  const SPACER_ID = "sycm-decoration-exporter-toolbar-spacer";
  const ENTRY_BUTTON_ID = "sycm-decoration-exporter-entry";
  const VISUAL_ROOT_ID = "sycm-decoration-exporter-visual-root";
  const previousContentInstance = globalThis.__SYCM_EXPORT_CONTENT_READY__;
  if (previousContentInstance?.version === CONTENT_VERSION) {
    previousContentInstance.activate?.();
    return;
  }
  previousContentInstance?.dispose?.();
  const contentInstance = {
    version: CONTENT_VERSION,
    alive: true,
    port: null,
    entryButtonInitializing: false,
    detailPreviewInitializing: false,
    detailPreviewInitialized: false,
    ownedTimers: new Set(),
    ownedCleanups: new Set(),
    addOwnedCleanup(cleanup) {
      let active = true;
      const ownedCleanup = () => {
        if (!active) return;
        active = false;
        this.ownedCleanups.delete(ownedCleanup);
        cleanup();
      };
      this.ownedCleanups.add(ownedCleanup);
      return ownedCleanup;
    },
    dispose() {
      this.ownedTimers.forEach((timer) => {
        clearInterval(timer);
        clearTimeout(timer);
      });
      this.ownedTimers.clear();
      [...this.ownedCleanups].forEach((cleanup) => cleanup());
      this.ownedCleanups.clear();
      document.getElementById(TOOLBAR_ID)?.remove();
      document.getElementById(SPACER_ID)?.remove();
      document.querySelectorAll(".sycm-export-point,.sycm-export-block").forEach((node) => node.remove());
      this.alive = false;
    }
  };
  globalThis.__SYCM_EXPORT_CONTENT_READY__ = contentInstance;
  const TARGET_RE = /sycm\.taobao\.com|market\.m\.taobao\.com|wangpu\.taobao\.com|siteadmin\.taobao\.com|siteadmin\.tmall\.com|isv-siteadmin\.taobao\.com/;
  let lastSnapshot = null;
  let visualPreview = null;
  let visualPreviewCleanup = null;
  let sycmDiagnosticData = null;
  let activeDiagnosticContext = null;
  let refreshDiagnosticSnapshot = null;
  let lastPageStability = null;
  let activeCarouselPolicy = SycmCarouselPolicy.normalize(SycmCarouselPolicy.DEFAULT);
  let activeMetricKey = "clickCnt";

  const getText = (root, selectors) => {
    for (const selector of selectors) {
      const node = root.querySelector(selector);
      if (node?.textContent?.trim()) return node.textContent.trim();
    }
    return "";
  };
  const findNumber = (root, labels) => {
    for (const label of labels) {
      const nodes = [...root.querySelectorAll("th,td,dt,dd,span,div")];
      const labelNode = nodes.find((node) => node.childElementCount < 3 && node.textContent?.trim() === label);
      const sibling = labelNode?.nextElementSibling?.textContent?.trim();
      if (sibling && /^-?[\d,.]+%?$/.test(sibling)) return sibling;
    }
    return null;
  };
  const domFallback = () => {
    const candidates = [...document.querySelectorAll(
      "[data-module-id],[data-widget-id],[class*='module'],[class*='diagnos'],tr"
    )].filter((node) => node.getBoundingClientRect().width > 0 && node.getBoundingClientRect().height > 0);
    const rows = [];
    candidates.slice(0, 1200).forEach((node, index) => {
      const itemClickUsers = findNumber(node, ["点击人数", "点击用户数"]);
      const moduleClickUsers = findNumber(node, ["模块点击人数"]);
      if (itemClickUsers == null && moduleClickUsers == null) return;
      const raw = {
        structureName: getText(node, ["[class*='module-name']", "[class*='block-name']", "th:first-child"]),
        itemName: getText(node, ["[class*='item-name']", "[class*='content-name']", "td:nth-child(2)"]),
        description: getText(node, ["[class*='description']", "[class*='title']", "td:nth-child(3)"]),
        itemClickUsers,
        itemPayUsers: findNumber(node, ["支付人数"]),
        itemClickRate: findNumber(node, ["点击率"]),
        itemPayConversionRate: findNumber(node, ["引导支付转化率"]),
        moduleClickUsers,
        modulePayUsers: findNumber(node, ["模块支付人数"]),
        moduleClickRate: findNumber(node, ["模块点击率"]),
        moduleConversionRate: findNumber(node, ["模块转化率"]),
        uv: findNumber(document, ["UV", "访客数"])
      };
      rows.push(SycmDataModel.normalizeRow(raw, { source: "dom", index }));
    });
    return SycmDataModel.dedupe(rows);
  };
  const metadata = () => ({
    pageUrl: location.href,
    pageTitle: document.title,
    shopName: getText(document, ["[class*='shop-name']", "[class*='seller-name']", "h1"]) || "店铺",
    capturedAt: new Date().toISOString()
  });
  const queryValue = (url, key) => {
    try { return new URL(url, location.href).searchParams.get(key) || ""; }
    catch { return ""; }
  };
  const deepMetric = (value, names, depth = 0) => {
    if (depth > 9 || value == null || typeof value !== "object") return null;
    for (const name of names) {
      if (Object.prototype.hasOwnProperty.call(value, name)) {
        const raw = value[name]?.value ?? value[name];
        const parsed = Number(String(raw).replace(/,/g, "").replace("%", ""));
        if (Number.isFinite(parsed)) return String(raw).includes("%") ? parsed / 100 : parsed;
      }
    }
    for (const child of Object.values(value)) {
      const found = deepMetric(child, names, depth + 1);
      if (found != null) return found;
    }
    return null;
  };
  const metricValue = (record, key, rate = false) => {
    const raw = record?.[key]?.value ?? record?.[key] ?? null;
    if (raw == null || raw === "") return null;
    const parsed = Number(String(raw).replace(/,/g, "").replace("%", ""));
    if (!Number.isFinite(parsed)) return null;
    if (String(raw).includes("%")) return parsed / 100;
    if (rate && parsed > 1 && parsed <= 100) return parsed / 100;
    return parsed;
  };
  const recordText = (record, keys) => {
    for (const key of keys) {
      const value = record?.[key]?.value ?? record?.[key];
      if (value != null && typeof value !== "object" && String(value).trim()) return String(value).trim();
    }
    return "";
  };
  const domDescription = (spmd, index) => {
    let node = null;
    try { node = document.querySelector(`[data-spmd="${CSS.escape(spmd)}"]`); } catch (_) {}
    if (!node) return { itemName: `点击区域-${index + 1}`, description: spmd };
    const img = node.querySelector("img");
    const description = img?.alt || img?.title || node.getAttribute("aria-label") ||
      node.textContent?.replace(/\s+/g, " ").trim().slice(0, 80) || spmd;
    const itemName = node.getAttribute("data-title") || node.getAttribute("title") || `点击区域-${index + 1}`;
    return { itemName, description };
  };
  const floorCandidateStatus = (floor, authoritativeContainers = [], candidateSet = null) => {
    if (!floor?.isConnected) return { eligible: false, reason: "disconnected" };
    if (authoritativeContainers.length &&
      !authoritativeContainers.some((container) => container.contains(floor))) {
      return { eligible: false, reason: "outside-content-flow" };
    }
    if (candidateSet) {
      let ancestor = floor.parentElement;
      while (ancestor) {
        if (candidateSet.has(ancestor)) return { eligible: false, reason: "nested-floor" };
        ancestor = ancestor.parentElement;
      }
    }
    return { eligible: true, reason: "" };
  };
  const collectEligibleDomFloors = (root = document) => {
    const floors = [];
    const excluded = [];
    const seenIds = new Set();
    const candidates = [...root.querySelectorAll("[id^='floorId-']")];
    const candidateSet = new Set(candidates);
    const authoritativeContainers = [...root.querySelectorAll(".module-list-wrapper")]
      .filter((container) =>
        typeof container.contains === "function" &&
        candidates.some((floor) => container.contains(floor))
      );
    candidates.forEach((floor) => {
      const status = floorCandidateStatus(floor, authoritativeContainers, candidateSet);
      if (!status.eligible) {
        excluded.push({ id: floor.id || "", reason: status.reason });
        return;
      }
      if (seenIds.has(floor.id)) {
        excluded.push({ id: floor.id || "", reason: "duplicate-id" });
        return;
      }
      seenIds.add(floor.id);
      floors.push(floor);
    });
    return { floors, excluded };
  };
  const buildDiagnosticRegistry = (response, resolver = {}) => {
    const data = response?.data || {};
    const blocks = Array.isArray(data.blockData) ? data.blockData : [];
    const positions = Array.isArray(data.positionData) ? data.positionData : [];
    const blockEntries = blocks.map((block, index) => {
      const id = String(block?.id?.value || "");
      const wid = id.split("_").pop() || `${index + 1}`;
      const resolved = resolver.block?.(wid, block) || {};
      return { id, wid, block, index, matched: resolved.matched !== false, ...resolved, positions: [] };
    });
    const blockById = new Map(blockEntries.map((entry) => [entry.id, entry]));
    const blockByWid = new Map(blockEntries.map((entry) => [entry.wid, entry]));
    const seenPositionIds = new Set();
    const positionEntries = positions.map((position, index) => {
      const id = String(position?.id?.value || "");
      if (!id || seenPositionIds.has(id)) return null;
      seenPositionIds.add(id);
      const parts = id.split("_");
      const prefix = parts.slice(0, 3).join("_");
      const resolved = resolver.position?.(id, position) || {};
      const block = blockById.get(prefix) || (resolved.floorId ? blockByWid.get(String(resolved.floorId)) : null);
      const entry = {
        id, prefix, position, index, blockId: block?.id || "", blockWid: block?.wid || "",
        matched: resolved.matched !== false, ...resolved
      };
      return entry;
    }).filter(Boolean);
    const domFloorCandidates = collectEligibleDomFloors(document);
    const domFloors = domFloorCandidates.floors;
    const pageBlocks = domFloors.map((floor, pageIndex) => {
      const wid = floor.id.replace("floorId-", "");
      const apiEntry = blockByWid.get(wid);
      if (apiEntry) {
        apiEntry.pageIndex = pageIndex;
        apiEntry.floor = floor;
        return apiEntry;
      }
      const structureName = floor.getAttribute("data-title") ||
        floor.querySelector("[class*='module-title'],[class*='title']")?.textContent?.replace(/\s+/g, " ").trim().slice(0, 80) ||
        `模块-${pageIndex + 1}`;
      return {
        id: `dom_${wid}`, wid, block: null, index: blocks.length + pageIndex,
        pageIndex, matched: true, floor, target: floor, structureName, positions: [],
        missingApiData: true
      };
    });
    const pageStructure = globalThis.SycmPageStructure?.scan(document) || [];
    const reconciledPage = globalThis.SycmPageStructure?.reconcile({
      pageModules: pageStructure,
      apiBlocks: blocks,
      apiPositions: positions
    }) || { modules: [], unmatchedApiPositions: [], pageLogicalRows: 0 };
    reconciledPage.modules.forEach((module) => {
      const blockEntry = pageBlocks.find((entry) => String(entry.wid) === String(module.stableBlockId));
      if (!blockEntry) return;
      const pagePositions = module.nodes.map((node) => {
        const target = node.targets?.[0] || null;
        return {
          id: node.positionId,
          prefix: node.sourceBlockId || blockEntry.id,
          position: node.position || null,
          index: node.pageOrder,
          blockId: blockEntry.id,
          blockWid: blockEntry.wid,
          matched: Boolean(node.position),
          target,
          targets: node.targets || [],
          floorId: blockEntry.wid,
          itemName: node.itemName,
          description: node.itemName || node.positionId,
          pageLogicalNode: true,
          warningCode: node.warningCode,
          warning: node.warning,
          lastRect: node.lastRect || null
        };
      });
      blockEntry.positions = pagePositions;
    });
    const visiblePositions = pageBlocks.flatMap((entry) => entry.positions)
      .filter((entry) => entry.position && entry.blockId);
    const unmatchedApiPositionIds = new Set(reconciledPage.unmatchedApiPositions);
    return {
      blocks: blockEntries,
      positions: positionEntries,
      pageBlocks,
      visibleBlocks: pageBlocks,
      visiblePositions,
      unmatchedBlocks: blockEntries.filter((entry) => !entry.matched),
      unmatchedPositions: positionEntries.filter((entry) =>
        unmatchedApiPositionIds.has(entry.id) || !entry.blockId
      ),
      domFloorCandidates: domFloors.length + domFloorCandidates.excluded.length,
      excludedDomFloors: domFloorCandidates.excluded,
      domPositionCount: new Set([...document.querySelectorAll("[data-spmd]")].map((node) => node.getAttribute("data-spmd")).filter(Boolean)).size,
      pageLogicalRows: reconciledPage.pageLogicalRows,
      pageModules: reconciledPage.modules,
      unmatchedApiPositionIds: reconciledPage.unmatchedApiPositions,
      apiPositionCount: positions.length
    };
  };
  const inferFloorIdFromPositionId = (positionId, hasFloor) => {
    const parts = String(positionId || "").split("_");
    if (parts.length < 3) return "";
    const wid = parts.slice(0, 3).pop() || "";
    return wid && hasFloor(wid) ? wid : "";
  };
  const transientPositionMemory = new Map();
  const rememberPositionResolution = (
    positionId,
    current,
    memory = transientPositionMemory,
    isFloorAvailable = () => true
  ) => {
    let previous = memory.get(positionId) || null;
    if (previous?.floorId && !isFloorAvailable(previous.floorId)) {
      memory.delete(positionId);
      previous = null;
    }
    if (current?.floorId) {
      memory.set(positionId, {
        floorId: current.floorId,
        itemName: current.itemName || previous?.itemName || "",
        description: current.description || previous?.description || ""
      });
    }
    const remembered = memory.get(positionId) || null;
    return {
      ...current,
      floorId: current?.floorId || remembered?.floorId || "",
      itemName: current?.itemName || remembered?.itemName || "",
      description: current?.description || remembered?.description || "",
      target: current?.target || null,
      targets: current?.targets || []
    };
  };
  const relativePlacement = (target, floor) => {
    if (!target || !floor) return "";
    const targetRect = target.getBoundingClientRect();
    const floorRect = floor.getBoundingClientRect();
    if (!targetRect.width || !targetRect.height || !floorRect.width || !floorRect.height) return "";
    const x = (targetRect.left + targetRect.width / 2 - floorRect.left) / floorRect.width;
    const y = (targetRect.top + targetRect.height / 2 - floorRect.top) / floorRect.height;
    if (y <= 0.3) return "顶部";
    if (y >= 0.7) return "底部";
    if (x <= 0.35) return "左侧";
    if (x >= 0.65) return "右侧";
    return "中部";
  };
  const domRegistryResolver = {
    block: (wid, block) => {
      const floor = document.querySelector(`#floorId-${CSS.escape(String(wid))}`);
      const target = floor?.querySelector(".module-wrapper") || floor;
      return {
        matched: Boolean(target),
        target,
        structureName: recordText(block, ["name", "title", "moduleName", "blockName", "moduleTitle"]) ||
          floor?.getAttribute("data-title") ||
          floor?.querySelector("[class*='module-title']")?.textContent?.trim() || `模块-${wid}`
      };
    },
    position: (id, _position) => {
      let targets = [];
      try { targets = [...document.querySelectorAll(`[data-spmd="${CSS.escape(id)}"]`)]; } catch (_) {}
      const target = targets[0] || null;
      const inferredFloorId = inferFloorIdFromPositionId(id, (wid) =>
        Boolean(document.querySelector(`#floorId-${CSS.escape(String(wid))}`))
      );
      const floor = target?.closest("[id^='floorId-']") ||
        (inferredFloorId
          ? document.querySelector(`#floorId-${CSS.escape(String(inferredFloorId))}`)
          : null);
      const floorId = floor?.id?.replace("floorId-", "") || inferredFloorId;
      const img = target?.querySelector("img");
      const resolved = rememberPositionResolution(id, {
        target,
        targets,
        floorId,
        placement: relativePlacement(target, floor),
        itemName: target?.getAttribute("data-gmname") || target?.getAttribute("data-title") || target?.getAttribute("title") || "",
        description: img?.alt || img?.title || target?.getAttribute("aria-label") ||
          target?.textContent?.replace(/\s+/g, " ").trim().slice(0, 80) || id
      }, transientPositionMemory, (wid) =>
        Boolean(document.querySelector(`#floorId-${CSS.escape(String(wid))}`))
      );
      return { ...resolved, matched: Boolean(target || resolved.floorId) };
    }
  };
  const CAROUSEL_COUNT_KEYS = [
    "clickCnt", "clickUv", "lePayBuyerCnt", "leOrderByrCnt", "leOrderAmt",
    "lePayAmt", "pageGuideCartByrCnt", "pageGuideCartCnt",
    "guideItemDetailPv", "guideItemDetailUv"
  ];
  const ASSOCIATED_METRIC_KEYS = [
    ...CAROUSEL_COUNT_KEYS,
    "clickRate", "lePayRate", "leOrderRate"
  ];
  const positionSuffix = (entry) => String(entry?.id || "").split("_").pop() || "";
  const mediaContentName = (entry) => {
    const suffix = positionSuffix(entry);
    if (/^tcdiy\d*video$/i.test(suffix)) return "弹窗自定义视频";
    if (/(?:video|shipin)/i.test(suffix) || entry?.target?.querySelector?.("video")) return "视频内容";
    return "";
  };
  const isHotspotEntry = (entry) => {
    const suffix = positionSuffix(entry);
    if (/^(?:tcrq|rq\d*|hot(?:spot|area)?\d*|clickarea\d*|touchpoint\d*)$/i.test(suffix)) return true;
    const tag = String(entry?.target?.tagName || "").toLowerCase();
    const role = entry?.target?.getAttribute?.("role") || "";
    return tag === "a" || tag === "button" || role === "link" || role === "button";
  };
  const entryHasMetrics = (entry) => ASSOCIATED_METRIC_KEYS.some((key) =>
    metricValue(entry?.position, key, /Rate$/.test(key)) != null
  );
  const targetRect = (entry) => {
    const raw = entry?.target?.getBoundingClientRect?.() || entry?.lastRect;
    if (!raw) return null;
    const left = Number(raw.left ?? raw.x);
    const top = Number(raw.top ?? raw.y);
    const width = Number(raw.width);
    const height = Number(raw.height);
    if (![left, top, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null;
    return { left, top, right: left + width, bottom: top + height, width, height };
  };
  const overlapRatio = (leftEntry, rightEntry) => {
    const left = targetRect(leftEntry);
    const right = targetRect(rightEntry);
    if (!left || !right) return 0;
    const width = Math.max(0, Math.min(left.right, right.right) - Math.max(left.left, right.left));
    const height = Math.max(0, Math.min(left.bottom, right.bottom) - Math.max(left.top, right.top));
    const intersection = width * height;
    return intersection / Math.min(left.width * left.height, right.width * right.height);
  };
  const associateMediaHotspots = (entries) => {
    const source = [...(entries || [])];
    const consumed = new Set();
    const output = [];
    source.forEach((media) => {
      if (consumed.has(media) || !mediaContentName(media) || entryHasMetrics(media)) return;
      const candidates = source
        .filter((candidate) =>
          candidate !== media &&
          !consumed.has(candidate) &&
          candidate.blockId === media.blockId &&
          isHotspotEntry(candidate) &&
          entryHasMetrics(candidate)
        )
        .map((candidate) => ({ candidate, overlap: overlapRatio(media, candidate) }))
        .filter(({ overlap }) => overlap >= 0.72)
        .sort((a, b) => b.overlap - a.overlap || a.candidate.index - b.candidate.index);
      const hotspot = candidates[0]?.candidate;
      if (!hotspot) return;
      consumed.add(media);
      consumed.add(hotspot);
      const position = { ...(media.position || {}) };
      ASSOCIATED_METRIC_KEYS.forEach((key) => {
        if (metricValue(hotspot.position, key, /Rate$/.test(key)) != null) {
          position[key] = hotspot.position[key];
        }
      });
      output.push({
        ...media,
        index: Math.min(media.index, hotspot.index),
        position,
        matched: media.matched || hotspot.matched,
        warningCode: hotspot.warningCode || "",
        warning: hotspot.warning || "",
        itemName: mediaContentName(media) || media.itemName,
        combinedPositionIds: [media.id, hotspot.id],
        sourceTargets: [
          ...(media.targets?.length ? media.targets : [media.target]),
          ...(hotspot.targets?.length ? hotspot.targets : [hotspot.target])
        ].filter(Boolean),
        hierarchy: { ...(media.hierarchy || {}), mediaHotspotAssociated: true }
      });
    });
    source.forEach((entry) => {
      if (!consumed.has(entry)) output.push(entry);
    });
    return output.sort((a, b) => a.index - b.index);
  };
  const combineCarouselPositions = (entries, requestedPolicy = SycmCarouselPolicy.DEFAULT) => {
    const policy = SycmCarouselPolicy.effective(requestedPolicy);
    const groups = new Map();
    const standalone = [];
    const nestedTouchpointIndexes = new Map();
    const knownLevel1Indexes = new Set();
    entries.forEach((entry) => {
      const suffix = entry.id.split("_").pop() || "";
      const topMatch = suffix.match(/^pop(\d+)$/);
      if (topMatch) knownLevel1Indexes.add(Number(topMatch[1]));
      const match = suffix.match(/^twopop(\d+)pop(\d+)$/);
      if (!match) return;
      const outerIndex = Number(match[1]);
      knownLevel1Indexes.add(outerIndex);
      if (!nestedTouchpointIndexes.has(outerIndex)) nestedTouchpointIndexes.set(outerIndex, new Set());
      nestedTouchpointIndexes.get(outerIndex).add(Number(match[2]));
    });
    const nestedContentIdentity = (outerIndex, suffix) => {
      const knownIndexes = [...(nestedTouchpointIndexes.get(outerIndex) || [])]
        .map(String)
        .sort((a, b) => b.length - a.length || Number(a) - Number(b));
      const knownPrefix = knownIndexes.find((index) => suffix.startsWith(index));
      if (knownPrefix != null) {
        return { innerIndex: Number(knownPrefix), partSuffix: suffix.slice(knownPrefix.length) };
      }
      const fallback = suffix.match(/^(\d)(.*)$/);
      return fallback
        ? { innerIndex: Number(fallback[1]), partSuffix: fallback[2] }
        : null;
    };
    const groupFor = (index) => {
      if (!groups.has(index)) groups.set(index, { topTouchpoint: null, descendants: [] });
      return groups.get(index);
    };
    const legacyLevel1Identity = (suffix) => {
      const known = [...knownLevel1Indexes].map(String)
        .sort((a, b) => b.length - a.length || Number(a) - Number(b));
      const prefix = known.find((index) => suffix.startsWith(index));
      if (prefix != null) return { outerIndex: Number(prefix), remainder: suffix.slice(prefix.length) };
      const fallback = suffix.match(/^(\d)(.*)$/);
      return fallback ? { outerIndex: Number(fallback[1]), remainder: fallback[2] } : null;
    };
    entries.forEach((entry) => {
      const suffix = entry.id.split("_").pop() || "";
      let match = suffix.match(/^pop(\d+)$/);
      if (match) {
        groupFor(Number(match[1])).topTouchpoint = entry;
        return;
      }
      match = suffix.match(/^lhzlb(\d+)$/);
      if (match) {
        groupFor(Number(match[1])).descendants.push({ entry, role: "轮播内容" });
        return;
      }
      match = suffix.match(/^lb(?!two)(.+)$/);
      if (match) {
        const identity = legacyLevel1Identity(match[1]);
        if (!identity) {
          standalone.push(entry);
          return;
        }
        groupFor(identity.outerIndex).descendants.push({
          entry, role: "二级轮播内容", legacyRemainder: identity.remainder
        });
        return;
      }
      match = suffix.match(/^lbtwo(\d+)lb(.+)$/);
      if (match) {
        const outerIndex = Number(match[1]);
        const identity = nestedContentIdentity(outerIndex, match[2]);
        if (!identity) {
          standalone.push(entry);
          return;
        }
        groupFor(Number(match[1])).descendants.push({
          entry,
          role: "二级轮播内容",
          nested: true,
          innerIndex: identity.innerIndex,
          partSuffix: identity.partSuffix
        });
        return;
      }
      match = suffix.match(/^twopop(\d+)pop(\d+)$/);
      if (match) {
        groupFor(Number(match[1])).descendants.push({
          entry, role: "二级轮播触点", nested: true, innerIndex: Number(match[2])
        });
        return;
      }
      standalone.push(entry);
    });
    const sortedGroupEntries = [...groups.entries()].sort((a, b) => a[0] - b[0]);
    const anchorSlots = [...groups.values()].map((group) => {
      const indexes = [
        group.topTouchpoint?.index,
        ...group.descendants.map((item) => item.entry.index)
      ].filter(Number.isFinite);
      return indexes.length ? Math.min(...indexes) : 0;
    }).sort((a, b) => a - b);
    const groupAnchors = new Map(
      sortedGroupEntries.map(([index], order) => [index, anchorSlots[order] ?? 0])
    );
    let carouselAnchor = 0;
    let carouselOrder = 0;
    const nextCarouselSortIndex = () => carouselAnchor + (++carouselOrder / 10000);
    const orderedCarouselEntry = (entry) => ({
      ...entry,
      hierarchy: {
        ...(entry.hierarchy || {}),
        sortIndex: nextCarouselSortIndex()
      }
    });
    const mergeEntries = (sourceEntries, baseEntry, itemName, hierarchy = {}) => {
      const records = sourceEntries.map((entry) => entry.position);
      const position = {};
      CAROUSEL_COUNT_KEYS.forEach((key) => {
        const values = records.map((record) => metricValue(record, key)).filter((value) => value != null);
        if (values.length) position[key] = { value: values.reduce((sum, value) => sum + value, 0) };
      });
      const clickRateValues = records.map((record) => metricValue(record, "clickRate", true)).filter((value) => value != null);
      if (clickRateValues.length) {
        position.clickRate = { value: clickRateValues.reduce((sum, value) => sum + value, 0) };
      }
      const clickUv = metricValue(position, "clickUv");
      const payUsers = metricValue(position, "lePayBuyerCnt");
      const derivedPayRate = SycmDataModel.deriveConversion(payUsers, clickUv);
      if (derivedPayRate != null) {
        position.lePayRate = { value: derivedPayRate };
      } else {
        const explicitPayRate = metricValue(baseEntry?.position, "lePayRate", true) ??
          sourceEntries.map((entry) => metricValue(entry.position, "lePayRate", true))
            .find((value) => value != null);
        if (explicitPayRate != null) position.lePayRate = { value: explicitPayRate };
      }
      return {
        ...baseEntry,
        id: `${baseEntry.blockId}_${itemName.replace(/[^\w.-]+/g, "")}`,
        position,
        matched: sourceEntries.some((entry) => entry.matched),
        target: baseEntry.target || sourceEntries.find((entry) => entry.target)?.target || null,
        itemName,
        combinedPositionIds: sourceEntries.map((entry) => entry.id),
        sourceTargets: sourceEntries.flatMap((entry) =>
          entry.targets?.length ? entry.targets : [entry.target]).filter(Boolean),
        hierarchy
      };
    };
    const combined = [];
    sortedGroupEntries.forEach(([index, group]) => {
      carouselAnchor = groupAnchors.get(index) ?? 0;
      carouselOrder = 0;
      const nestedDescendants = group.descendants.filter((item) => item.nested);
      if (nestedDescendants.length) {
        if (group.topTouchpoint) {
          combined.push(mergeEntries(
            [group.topTouchpoint],
            group.topTouchpoint,
            `一级触点${index + 1}`,
            {
              level1Group: index,
              level1TouchpointOnly: true,
              sortIndex: nextCarouselSortIndex()
            }
          ));
        }
        const innerGroups = new Map();
        nestedDescendants.forEach((item) => {
          if (!innerGroups.has(item.innerIndex)) innerGroups.set(item.innerIndex, { contents: [], touchpoints: [] });
          const inner = innerGroups.get(item.innerIndex);
          if (item.role === "二级轮播触点") inner.touchpoints.push(item.entry);
          else inner.contents.push(item.entry);
        });
        [...innerGroups.entries()].sort((a, b) => a[0] - b[0]).forEach(([innerIndex, inner]) => {
          const baseEntry = inner.contents[0] || inner.touchpoints[0];
          if (!baseEntry) return;
          if (!policy.mergeTouchpoints && policy.standaloneTouchpoints) {
            inner.touchpoints
              .sort((a, b) => a.index - b.index)
              .forEach((touchpoint, touchpointOrder) => {
              const suffix = inner.touchpoints.length > 1 ? `（${touchpointOrder + 1}）` : "";
              combined.push(mergeEntries(
                [touchpoint],
                touchpoint,
                `二级触点${index + 1}.${innerIndex + 1}${suffix}`,
                {
                  level1Group: index,
                  level2Group: innerIndex,
                  level2TouchpointOnly: true,
                  sortIndex: nextCarouselSortIndex()
                }
              ));
            });
          }
          const sourceEntries = policy.mergeTouchpoints
            ? [...inner.contents, ...inner.touchpoints]
            : [...inner.contents];
          if (sourceEntries.length) {
            combined.push(mergeEntries(
              sourceEntries,
              inner.contents[0] || baseEntry,
              `二级轮播内容-${index + 1}.${innerIndex + 1}`,
              {
                level1Group: index,
                level2Group: innerIndex,
                sortIndex: nextCarouselSortIndex(),
                contentParts: inner.contents.length,
                level2Touchpoints: policy.mergeTouchpoints ? inner.touchpoints.length : 0,
                synthesizedFromTouchpoint: policy.mergeTouchpoints && inner.contents.length === 0
              }
            ));
          }
        });
        group.descendants
          .filter((item) => !item.nested)
          .sort((a, b) => a.entry.index - b.entry.index)
          .forEach(({ entry }) => combined.push(orderedCarouselEntry(entry)));
        return;
      }
      if (group.topTouchpoint && !group.descendants.length) {
        if (policy.mergeTouchpoints) {
          combined.push(mergeEntries([group.topTouchpoint], group.topTouchpoint, `轮播内容-${index + 1}`, {
            level1Group: index,
            level1Touchpoints: 1,
            descendants: 0,
            synthesizedFromTouchpoint: true,
            sortIndex: nextCarouselSortIndex()
          }));
        } else if (policy.standaloneTouchpoints) {
          combined.push(mergeEntries(
            [group.topTouchpoint],
            group.topTouchpoint,
            `轮播触点${index + 1}`,
            {
              level1Group: index,
              ordinaryTouchpointOnly: true,
              sortIndex: nextCarouselSortIndex()
            }
          ));
        }
        return;
      }
      if (!group.topTouchpoint) {
        group.descendants
          .sort((a, b) => a.entry.index - b.entry.index)
          .forEach(({ entry }) => combined.push(orderedCarouselEntry(entry)));
        return;
      }
      if (!policy.mergeTouchpoints && policy.standaloneTouchpoints) {
        combined.push(mergeEntries(
          [group.topTouchpoint],
          group.topTouchpoint,
          `轮播触点${index + 1}`,
          {
            level1Group: index,
            ordinaryTouchpointOnly: true,
            sortIndex: nextCarouselSortIndex()
          }
        ));
      }
      const contentEntries = group.descendants.map(({ entry }) => entry);
      const sourceEntries = policy.mergeTouchpoints
        ? [group.topTouchpoint, ...contentEntries]
        : contentEntries;
      if (!sourceEntries.length) return;
      combined.push(mergeEntries(sourceEntries, contentEntries[0] || group.topTouchpoint, `轮播内容-${index + 1}`, {
          level1Group: index,
          level1Touchpoints: policy.mergeTouchpoints ? 1 : 0,
          descendants: group.descendants.length,
          level2Touchpoints: group.descendants.filter((item) => item.role === "二级轮播触点").length,
          level2Contents: group.descendants.filter((item) => item.role !== "二级轮播触点").length,
          sortIndex: nextCarouselSortIndex()
      }));
    });
    return [...combined, ...standalone].sort((a, b) =>
      (a.hierarchy?.sortIndex ?? a.index) - (b.hierarchy?.sortIndex ?? b.index)
    );
  };
  const exportableCarouselPositions = (entries, policy = SycmCarouselPolicy.DEFAULT) =>
    combineCarouselPositions(associateMediaHotspots(entries), policy).filter((entry) => {
    if (entry.combinedPositionIds?.length) return true;
    const suffix = entry.id.split("_").pop() || "";
    if (/^(pop\d+|twopop\d+pop\d+)$/.test(suffix)) return false;
    if (/^close$/i.test(suffix)) return false;
    return true;
    });
  const combineOfficialContentAndTouchpoint = (contentPosition, touchpointPosition) => {
    if (!touchpointPosition) return contentPosition;
    const position = { ...(contentPosition || {}) };
    CAROUSEL_COUNT_KEYS.forEach((key) => {
      const values = [contentPosition, touchpointPosition]
        .map((record) => metricValue(record, key))
        .filter((value) => value != null);
      if (values.length) position[key] = { value: values.reduce((sum, value) => sum + value, 0) };
    });
    const clickRateValues = [contentPosition, touchpointPosition]
      .map((record) => metricValue(record, "clickRate", true))
      .filter((value) => value != null);
    if (clickRateValues.length) {
      position.clickRate = { value: clickRateValues.reduce((sum, value) => sum + value, 0) };
    }
    const clickUv = metricValue(position, "clickUv");
    const payUsers = metricValue(position, "lePayBuyerCnt");
    const derivedPayRate = SycmDataModel.deriveConversion(payUsers, clickUv);
    if (derivedPayRate != null) {
      position.lePayRate = { value: derivedPayRate };
    } else {
      const explicitPayRate = metricValue(contentPosition, "lePayRate", true) ??
        metricValue(touchpointPosition, "lePayRate", true);
      if (explicitPayRate != null) position.lePayRate = { value: explicitPayRate };
    }
    return position;
  };
  const alignOfficialCarouselMetrics = (
    pageEntries = [],
    availableEntries = [],
    requestedPolicy = SycmCarouselPolicy.DEFAULT
  ) => {
    const policy = SycmCarouselPolicy.normalize(requestedPolicy);
    const canonicalByBlockAndGroup = new Map();
    const touchpointByBlockAndGroup = new Map();
    const domConfirmedTouchpointBlocks = new Set(
      pageEntries
        .filter((entry) => Number(entry?.hierarchy?.level1Touchpoints) > 0)
        .map((entry) => String(entry.blockId || ""))
        .filter(Boolean)
    );
    availableEntries.forEach((entry) => {
      const match = positionSuffix(entry).match(/^lhzlb(\d+)$/i);
      const blockId = String(entry?.blockId || "");
      if (match && blockId && entry?.position) {
        canonicalByBlockAndGroup.set(`${blockId}:${Number(match[1])}`, entry);
      }
      const touchpointMatch = positionSuffix(entry).match(/^pop(\d+)$/i);
      if (touchpointMatch && blockId && entry?.position) {
        touchpointByBlockAndGroup.set(`${blockId}:${Number(touchpointMatch[1])}`, entry);
        if (entry.pageLogicalNode) domConfirmedTouchpointBlocks.add(blockId);
      }
    });
    return pageEntries.map((entry) => {
      const group = entry?.hierarchy?.level1Group;
      if (
        !Number.isInteger(group) ||
        entry.hierarchy?.level1TouchpointOnly ||
        entry.hierarchy?.ordinaryTouchpointOnly ||
        entry.hierarchy?.level2Group != null
      ) return entry;
      const key = `${String(entry.blockId || "")}:${group}`;
      const hasPageDetailedContent = (entry.combinedPositionIds || [entry.id]).some((id) =>
        /^lb(?!two)/i.test(String(id || "").split("_").pop() || "")
      );
      if (hasPageDetailedContent) {
        const alreadyIncludesTouchpoint = Number(entry.hierarchy?.level1Touchpoints) > 0 ||
          (entry.combinedPositionIds || []).some((id) =>
            new RegExp(`_pop${group}$`, "i").test(String(id || ""))
          );
        const moduleTouchpoint = policy.mergeTouchpoints &&
          !alreadyIncludesTouchpoint &&
          domConfirmedTouchpointBlocks.has(String(entry.blockId || ""))
          ? touchpointByBlockAndGroup.get(key)
          : null;
        if (!moduleTouchpoint) return entry;
        return {
          ...entry,
          position: combineOfficialContentAndTouchpoint(entry.position, moduleTouchpoint.position),
          combinedPositionIds: [...new Set([
            ...(entry.combinedPositionIds || [entry.id]).filter(Boolean),
            moduleTouchpoint.id
          ])],
          hierarchy: {
            ...(entry.hierarchy || {}),
            level1Touchpoints: 1,
            moduleTouchpointAligned: true
          }
        };
      }
      const canonical = canonicalByBlockAndGroup.get(key);
      if (!canonical) return entry;
      const hasDomTouchpoint = Number(entry.hierarchy?.level1Touchpoints) > 0;
      const touchpoint = policy.mergeTouchpoints && hasDomTouchpoint
        ? touchpointByBlockAndGroup.get(key)
        : null;
      return {
        ...entry,
        position: combineOfficialContentAndTouchpoint(canonical.position, touchpoint?.position),
        matched: true,
        warningCode: "",
        warning: "",
        combinedPositionIds: [...new Set([
          ...(entry.combinedPositionIds || [entry.id]).filter(Boolean),
          canonical.id,
          touchpoint?.id
        ].filter(Boolean))],
        hierarchy: {
          ...(entry.hierarchy || {}),
          officialAggregateAligned: true,
          officialMetricSourceIds: [canonical.id, touchpoint?.id].filter(Boolean)
        }
      };
    });
  };
  const isProductIdDetailPosition = (entry) =>
    /(?:^|[-_])items_rank_[^_]+_[1-9]\d{7,}$/i.test(String(entry?.id || ""));
  const isProductIdDetailBlock = (blockEntry) => {
    const positions = blockEntry?.positions || [];
    return positions.length > 0 && positions.every(isProductIdDetailPosition);
  };
  const restoreDomConfirmedOrdinaryTouchpoints = (pagePositions = [], apiPositions = []) => {
    const pageTouchpoints = pagePositions.filter((entry) => /^pop\d+$/i.test(positionSuffix(entry)));
    if (!pageTouchpoints.length) return pagePositions;
    const apiTouchpoints = new Map();
    apiPositions.forEach((entry) => {
      const match = positionSuffix(entry).match(/^pop(\d+)$/i);
      if (match && entry?.position) apiTouchpoints.set(Number(match[1]), entry);
    });
    const hydratedPagePositions = pagePositions.map((entry) => {
      const match = positionSuffix(entry).match(/^pop(\d+)$/i);
      const apiEntry = match ? apiTouchpoints.get(Number(match[1])) : null;
      if (!match || entry?.position || !apiEntry) return entry;
      return {
        ...entry,
        position: apiEntry.position,
        matched: entry.matched || apiEntry.matched,
        hydratedFromSameBlockApi: true
      };
    });
    const knownGroups = [...apiTouchpoints.keys()].sort((a, b) => String(b).length - String(a).length || b - a);
    const contentGroups = new Set();
    hydratedPagePositions.forEach((entry) => {
      const suffix = positionSuffix(entry);
      let match = suffix.match(/^lhzlb(\d+)$/i);
      if (match) {
        contentGroups.add(Number(match[1]));
        return;
      }
      match = suffix.match(/^lb(?!two)(.+)$/i);
      if (!match) return;
      const group = knownGroups.find((index) => match[1].startsWith(String(index)));
      if (group != null) contentGroups.add(group);
    });
    if (!contentGroups.size) return hydratedPagePositions;
    const existingGroups = new Set(pageTouchpoints.map((entry) =>
      Number(positionSuffix(entry).match(/^pop(\d+)$/i)?.[1])
    ));
    const restored = [...contentGroups]
      .filter((group) => !existingGroups.has(group) && apiTouchpoints.has(group))
      .map((group) => ({
        ...apiTouchpoints.get(group),
        restoredFromDomConfirmedCarousel: true
      }));
    return restored.length ? [...hydratedPagePositions, ...restored] : hydratedPagePositions;
  };
  const restoreDomConfirmedOrdinaryCarouselContents = (pagePositions = [], apiPositions = []) => {
    if (pagePositions.some((entry) => /^(?:lbtwo\d+lb.+|twopop\d+pop\d+)$/i.test(positionSuffix(entry)))) {
      return pagePositions;
    }
    const confirmedGroups = new Set(
      pagePositions
        .map((entry) => positionSuffix(entry).match(/^pop(\d+)$/i))
        .filter(Boolean)
        .map((match) => Number(match[1]))
    );
    if (!confirmedGroups.size) return pagePositions;
    const canonicalByGroup = new Map();
    apiPositions.forEach((entry) => {
      const match = positionSuffix(entry).match(/^lhzlb(\d+)$/i);
      if (match && entry?.position) canonicalByGroup.set(Number(match[1]), entry);
    });
    const knownGroups = [...confirmedGroups].sort((a, b) => String(b).length - String(a).length || b - a);
    const contentGroups = new Set();
    pagePositions.forEach((entry) => {
      const suffix = positionSuffix(entry);
      let match = suffix.match(/^lhzlb(\d+)$/i);
      if (match) {
        contentGroups.add(Number(match[1]));
        return;
      }
      match = suffix.match(/^lb(?!two)(.+)$/i);
      if (!match) return;
      const group = knownGroups.find((index) => match[1].startsWith(String(index)));
      if (group != null) contentGroups.add(group);
    });
    const restored = [...confirmedGroups]
      .filter((group) => !contentGroups.has(group) && canonicalByGroup.has(group))
      .map((group) => ({
        ...canonicalByGroup.get(group),
        pageLogicalNode: true,
        restoredFromDomConfirmedCarouselContent: true
      }));
    return restored.length ? [...pagePositions, ...restored] : pagePositions;
  };
  const alignedExportableBlockPositions = (
    blockEntry,
    registry = {},
    policy = SycmCarouselPolicy.DEFAULT
  ) => {
    const pagePositions = blockEntry?.positions || [];
    const apiPositions = (registry.positions || []).filter((entry) => entry.blockId === blockEntry?.id);
    const completePagePositions = restoreDomConfirmedOrdinaryCarouselContents(
      restoreDomConfirmedOrdinaryTouchpoints(pagePositions, apiPositions),
      apiPositions
    );
    return alignOfficialCarouselMetrics(
      exportableCarouselPositions(completePagePositions, policy),
      [...completePagePositions, ...apiPositions],
      policy
    );
  };
  const inferMissingPositionZeros = (
    entries = [],
    block = null,
    { hasUnmatchedApiPositions = false } = {}
  ) => {
    if (hasUnmatchedApiPositions || !entries.length) return entries;
    const nextEntries = entries.map((entry) => ({
      ...entry,
      position: entry.position ? { ...entry.position } : null,
      inferredZeroMetrics: [...(entry.inferredZeroMetrics || [])]
    }));
    let inferredAny = false;
    const inferMetricZero = (metricKey, moduleMetricKey, rateKey = "") => {
      const moduleValue = metricValue(block, moduleMetricKey);
      if (moduleValue == null) return false;
      const missing = nextEntries.filter((entry) => metricValue(entry.position, metricKey) == null);
      if (!missing.length || missing.some((entry) => entry.warningCode !== "missing-api-data")) return false;
      const missingSet = new Set(missing);
      const known = nextEntries.filter((entry) => !missingSet.has(entry));
      if (known.some((entry) => metricValue(entry.position, metricKey) == null)) return false;
      const knownTotal = known.reduce(
        (sum, entry) => sum + metricValue(entry.position, metricKey),
        0
      );
      if (knownTotal !== moduleValue) return false;
      missing.forEach((entry) => {
        entry.position = { ...(entry.position || {}) };
        entry.position[metricKey] = { value: 0 };
        if (rateKey) entry.position[rateKey] = { value: 0 };
        if (!entry.inferredZeroMetrics.includes(metricKey)) entry.inferredZeroMetrics.push(metricKey);
      });
      inferredAny = true;
      return true;
    };
    inferMetricZero("clickUv", "clickUv", "clickRate");
    inferMetricZero("lePayBuyerCnt", "lePayBuyerCnt");
    if (!inferredAny) return entries;
    return nextEntries.map((entry) => {
      const clickUsers = metricValue(entry.position, "clickUv");
      const payUsers = metricValue(entry.position, "lePayBuyerCnt");
      if (metricValue(entry.position, "lePayRate", true) == null) {
        const derivedPayRate = SycmDataModel.deriveConversion(payUsers, clickUsers);
        if (derivedPayRate != null) {
          entry.position = { ...(entry.position || {}), lePayRate: { value: derivedPayRate } };
        }
      }
      const resolved = ["clickUv", "lePayBuyerCnt", "clickRate", "lePayRate"]
        .every((key) => metricValue(entry.position, key, key.endsWith("Rate")) != null);
      if (resolved && entry.warningCode === "missing-api-data") {
        entry.warningCode = "";
        entry.warning = "";
      }
      if (entry.inferredZeroMetrics.length) {
        entry.inferredZero = true;
        entry.inferenceReason = `已返回子项合计与模块总数一致，推断 ${entry.inferredZeroMetrics.join("、")} 为零`;
      }
      return entry;
    });
  };
  const currentDiagnosticPageContext = (...sources) =>
    SycmPageContext.mergeDiagnosticContexts(...sources, location.href);
  if (globalThis.__SYCM_TEST_MODE__ && typeof chrome === "undefined") {
    globalThis.__SYCM_CAROUSEL_TEST__ = {
      combineCarouselPositions,
      exportableCarouselPositions,
      alignOfficialCarouselMetrics,
      alignedExportableBlockPositions,
      isProductIdDetailBlock,
      inferMissingPositionZeros,
      floorCandidateStatus,
      collectEligibleDomFloors,
      associateMediaHotspots,
      rememberPositionResolution,
      inferFloorIdFromPositionId
    };
    return;
  }
  try {
    contentInstance.port = chrome.runtime.connect({ name: "sycm-content-lifecycle" });
    contentInstance.port.onDisconnect.addListener(() => {
      contentInstance.alive = false;
    });
  } catch {
    contentInstance.alive = false;
  }
  const diagnosticRows = (
    response,
    registry = buildDiagnosticRegistry(response, domRegistryResolver),
    requestedPolicy = activeCarouselPolicy
  ) => {
    const policy = SycmCarouselPolicy.normalize(requestedPolicy);
    const data = response?.data || {};
    const uv = deepMetric(data, ["uv", "UV", "pageUv", "pageUV", "visitorCount"]);
    const rows = [];
    registry.visibleBlocks.filter((blockEntry) => !isProductIdDetailBlock(blockEntry)).forEach((blockEntry) => {
      const { block, index: blockIndex, structureName } = blockEntry;
      const alignedCarouselRows = alignedExportableBlockPositions(blockEntry, registry, policy);
      const alignedOfficialIds = new Set(
        alignedCarouselRows
          .filter((entry) => entry.hierarchy?.officialAggregateAligned)
          .flatMap((entry) => entry.combinedPositionIds || [])
      );
      if (alignedOfficialIds.size) {
        registry.unmatchedApiPositionIds = (registry.unmatchedApiPositionIds || [])
          .filter((id) => !alignedOfficialIds.has(id));
      }
      const hasUnmatchedApiPositions = (registry.unmatchedApiPositionIds || []).some((id) =>
        id === blockEntry.id || id.startsWith(`${blockEntry.id}_`)
      );
      const children = inferMissingPositionZeros(
        alignedCarouselRows,
        block,
        { hasUnmatchedApiPositions }
      );
      const sourceRows = children.length ? children : [null];
      sourceRows.forEach((positionEntry, positionIndex) => {
        const position = positionEntry?.position || null;
        const suffix = positionEntry?.id?.split("_").pop() || "";
        const semanticName = (() => {
          if (!positionEntry) return "模块整体";
          if (children.length === 1 && !positionEntry.combinedPositionIds) return "单内容";
          let match = suffix.match(/^lhzlb(\d+)$/);
          if (match) return `轮播内容-${Number(match[1]) + 1}`;
          match = suffix.match(/^lb(\d)(.*)$/);
          if (match) return `二级轮播内容-${Number(match[1]) + 1}.${match[2] || "1"}`;
          match = suffix.match(/^lbtwo(\d+)lb(.+)$/);
          if (match) return `二级轮播内容-${Number(match[1]) + 1}.${match[2]}`;
          match = suffix.match(/^twopop(\d+)pop(\d+)$/);
          if (match) return `二级触点${Number(match[1]) + 1}.${Number(match[2]) + 1}`;
          match = suffix.match(/^pop(\d+)$/);
          if (match) return `一级触点${Number(match[1]) + 1}`;
          return `子模块-${positionIndex + 1}`;
        })();
        const normalizedRow = SycmDataModel.normalizeRow({
          structureName,
          itemName: positionEntry?.hierarchy?.mediaHotspotAssociated
            ? (positionEntry.itemName || semanticName)
            : (recordText(position, ["name", "title", "positionName", "itemName"]) ||
              positionEntry?.itemName || semanticName),
          description: "",
          itemClickUsers: metricValue(position, "clickUv"),
          itemPayUsers: metricValue(position, "lePayBuyerCnt"),
          itemClickRate: metricValue(position, "clickRate", true),
          itemPayConversionRate: metricValue(position, "lePayRate", true),
          moduleClickUsers: metricValue(block, "clickUv"),
          modulePayUsers: metricValue(block, "lePayBuyerCnt"),
          moduleClickRate: metricValue(block, "clickRate", true),
          moduleConversionRate: metricValue(block, "lePayRate", true),
          moduleGuidePayAmount: metricValue(block, "lePayAmt"),
          uv
        }, { source: "sycm-diagnostic", index: `${blockIndex}-${positionIndex}` });
        if (blockEntry.missingApiData || positionEntry?.warningCode === "missing-api-data") {
          normalizedRow.warningCode = "missing-api-data";
          normalizedRow.warning = positionEntry?.warning || "页面存在，当前统计日期接口无数据";
        }
        if (positionEntry?.inferredZero) {
          normalizedRow.inferredZero = true;
          normalizedRow.inferenceReason = positionEntry.inferenceReason;
        }
        const sourcePositionIds = positionEntry?.combinedPositionIds?.length
          ? [...positionEntry.combinedPositionIds].sort()
          : [positionEntry?.id || "__module"];
        const previousStablePositionId = positionEntry?.hierarchy?.level1Group != null
          ? `carousel:${positionEntry.hierarchy.level1Group}:${
            positionEntry.hierarchy.level1TouchpointOnly
              ? "touchpoint"
              : (positionEntry.hierarchy.level2Group ?? "single")
          }`
          : (positionEntry?.id || "__module");
        const internalPositionId = positionEntry?.id?.startsWith(`${blockEntry.id}_`)
          ? positionEntry.id.slice(blockEntry.id.length + 1)
          : (positionEntry?.id || "__module");
        const stablePositionId = positionEntry?.hierarchy?.level1Group != null
          ? (positionEntry.hierarchy.level1TouchpointOnly
            ? `carousel:${positionEntry.hierarchy.level1Group}:level1-touchpoint`
            : (positionEntry.hierarchy.ordinaryTouchpointOnly
              ? `carousel:${positionEntry.hierarchy.level1Group}:ordinary-touchpoint`
              : (positionEntry.hierarchy.level2TouchpointOnly
                ? `carousel:${positionEntry.hierarchy.level1Group}:level2-touchpoint:${positionEntry.hierarchy.level2Group}`
                : `carousel:${positionEntry.hierarchy.level1Group}:content:${
                  positionEntry.hierarchy.level2Group ?? "single"
                }`)))
          : internalPositionId;
        const stableBlockId = blockEntry.wid || blockEntry.id;
        normalizedRow.legacyId = normalizedRow.id;
        const previousStableId = SycmDataModel.stableId([blockEntry.id, previousStablePositionId]);
        const standaloneTouchpoint = Boolean(
          positionEntry?.hierarchy?.ordinaryTouchpointOnly ||
          positionEntry?.hierarchy?.level2TouchpointOnly
        );
        normalizedRow.id = SycmDataModel.stableId([stableBlockId, stablePositionId]);
        normalizedRow.mappingAliases = [...new Set([
          normalizedRow.legacyId,
          ...(standaloneTouchpoint ? [] : [previousStableId])
        ])]
          .filter((id) => id && id !== normalizedRow.id);
        normalizedRow.sourceBlockId = blockEntry.id;
        normalizedRow.stableBlockId = stableBlockId;
        normalizedRow.sourcePositionIds = sourcePositionIds;
        normalizedRow.stablePositionId = stablePositionId;
        rows.push(normalizedRow);
      });
    });
    return rows;
  };
  const saveDiagnosticSnapshot = (
    response,
    registry = buildDiagnosticRegistry(response, domRegistryResolver),
    requestedPolicy = activeCarouselPolicy
  ) => {
    const policy = SycmCarouselPolicy.normalize(requestedPolicy);
    activeCarouselPolicy = policy;
    const rows = diagnosticRows(response, registry, policy);
    const logicalCarouselRowsByBlock = registry.visibleBlocks.map((entry) => {
      const exportRows = alignedExportableBlockPositions(entry, registry, policy);
      return {
        blockId: entry.id,
        widgetId: entry.wid,
        rowCount: exportRows.length,
        synthesizedNestedRows: exportRows.filter((row) =>
          row.hierarchy?.level2Group != null && row.hierarchy?.synthesizedFromTouchpoint
        ).length
      };
    });
    const rowIdCounts = rows.reduce((counts, row) => {
      counts.set(row.id, (counts.get(row.id) || 0) + 1);
      return counts;
    }, new Map());
    const audit = {
      rawBlocks: registry.blocks.length,
      rawPositions: registry.apiPositionCount ?? registry.positions.length,
      matchedBlocks: registry.visibleBlocks.length,
      apiMatchedBlocks: registry.visibleBlocks.filter((entry) => !entry.missingApiData).length,
      missingApiBlocks: registry.visibleBlocks.filter((entry) => entry.missingApiData).map((entry) => entry.wid),
      matchedPositions: registry.visiblePositions.length,
      domPositionCount: registry.domPositionCount,
      pageLogicalRows: registry.pageLogicalRows ?? registry.domPositionCount,
      unmatchedApiPositionIds: registry.unmatchedApiPositionIds || [],
      inferredZeroRows: rows.filter((row) => row.inferredZero).length,
      rawIncludedPositions: registry.visibleBlocks.reduce((sum, entry) => sum + entry.positions.length, 0),
      includedPositions: registry.visibleBlocks.filter((entry) => !isProductIdDetailBlock(entry)).reduce(
        (sum, entry) => sum + exportableCarouselPositions(entry.positions, policy).length,
        0
      ),
      excludedProductDetailModules: registry.visibleBlocks
        .filter(isProductIdDetailBlock)
        .map((entry) => ({
          blockId: entry.id,
          widgetId: entry.wid,
          positionIds: entry.positions.map((position) => position.id),
          reason: "product-id-detail-module"
        })),
      officialMetricAlignments: rows
        .filter((row) => row.sourcePositionIds?.some((id) => /_lhzlb\d+$/i.test(id)))
        .map((row) => ({
          rowId: row.id,
          blockId: row.sourceBlockId,
          sourcePositionIds: row.sourcePositionIds,
          metrics: {
            itemClickUsers: row.itemClickUsers,
            itemPayUsers: row.itemPayUsers,
            itemClickRate: row.itemClickRate,
            itemPayConversionRate: row.itemPayConversionRate,
            moduleClickUsers: row.moduleClickUsers,
            modulePayUsers: row.modulePayUsers,
            moduleClickRate: row.moduleClickRate,
            moduleConversionRate: row.moduleConversionRate,
            moduleGuidePayAmount: row.moduleGuidePayAmount
          }
        })),
      moduleMetricComparisons: registry.visibleBlocks.map((entry) => {
        const officialPositions = (registry.positions || []).filter((position) =>
          position.blockId === entry.id
        );
        return {
          blockId: entry.id,
          widgetId: entry.wid,
          structureName: entry.structureName,
          excludedFromExcel: isProductIdDetailBlock(entry),
          missingOfficialBlockMetrics: Boolean(entry.missingApiData),
          pagePositionIds: entry.positions.map((position) => position.id),
          officialPositionIds: officialPositions.map((position) => position.id),
          unmatchedOfficialPositionIds: (registry.unmatchedApiPositionIds || []).filter((id) =>
            id === entry.id || id.startsWith(`${entry.id}_`)
          ),
          moduleMetrics: {
            moduleClickUsers: metricValue(entry.block, "clickUv"),
            modulePayUsers: metricValue(entry.block, "lePayBuyerCnt"),
            moduleClickRate: metricValue(entry.block, "clickRate", true),
            moduleConversionRate: metricValue(entry.block, "lePayRate", true),
            moduleGuidePayAmount: metricValue(entry.block, "lePayAmt")
          }
        };
      }),
      synthesizedNestedCarouselRows: logicalCarouselRowsByBlock.reduce(
        (sum, entry) => sum + entry.synthesizedNestedRows,
        0
      ),
      logicalCarouselRowsByBlock,
      unmatchedBlockIds: registry.unmatchedBlocks.map((entry) => entry.id),
      unmatchedPositionIds: registry.unmatchedPositions.map((entry) => entry.id),
      domFloorCandidates: registry.domFloorCandidates,
      excludedDomFloors: registry.excludedDomFloors.length,
      excludedDomFloorIds: registry.excludedDomFloors.map((entry) => entry.id),
      carouselPolicy: policy,
      excelRows: rows.length,
      duplicateStableRowIds: [...rowIdCounts.entries()].filter(([, count]) => count > 1).map(([id]) => id)
    };
    audit.pageStructureComplete = lastPageStability?.complete !== false;
    audit.unstableModuleIds = lastPageStability?.unstableModuleIds || [];
    const snapshot = {
      ...metadata(),
      pageContext: activeDiagnosticContext || currentDiagnosticPageContext(),
      rows,
      networkRecords: 1,
      audit
    };
    lastSnapshot = snapshot;
    chrome.storage.local.set({ sycmExportSnapshot: snapshot });
    return snapshot;
  };
  const extractLegalityToken = () => {
    const content = document.querySelector("[name='microdata']")?.getAttribute("content") || "";
    const segment = content.split(";").find((item) => item.includes("legalityToken"));
    return segment?.split("=")[1] || "";
  };
  const openSycmDetailWindow = async () => {
    const iframe = document.querySelector("#flow-page-iframe") || document.querySelector("iframe");
    if (!iframe?.src) throw new Error("没有找到装修诊断店铺预览地址");
    const popup = window.open("about:blank", "sycm-loading",
      `width=400,height=800,location=no,menubar=no,resizable=yes,status=no,screenY=80,screenX=${Math.max(0, screenX + outerWidth - 430)}`);
    if (!popup) throw new Error("浏览器阻止了小窗口，请允许此网站弹出窗口");
    popup.document.body.innerHTML = "<p style='font:14px sans-serif;padding:20px'>正在读取装修诊断数据…</p>";
    try {
      const url = new URL(iframe.src, location.href);
      const pageUrl = new URL(url.href);
      pageUrl.searchParams.set("isSycm", "true");
      const token = extractLegalityToken();
      if (!token) throw new Error("未读取到生意参谋 legalityToken");
      const params = new URLSearchParams({
        appType: "20",
        dateRange: queryValue(location.href, "dateRange"),
        dateType: queryValue(location.href, "dateType"),
        pageId: queryValue(location.href, "pageId"),
        pageType: queryValue(location.href, "pageType"),
        spmb: queryValue(location.href, "spmb"),
        type: "all",
        _: String(Date.now()),
        token
      });
      const requestUrl = `https://sycm.taobao.com/flow/v2/decorate/wl/getPageDetailData.json?${params}`;
      const response = await fetch(requestUrl, {
        credentials: "include"
      });
      const json = await response.json();
      if (json?.code) throw new Error(json.message || `接口返回错误 ${json.code}`);
      popup.name = JSON.stringify(json);
      const pageContext = currentDiagnosticPageContext(location.href, requestUrl);
      chrome.storage.local.set({
        sycmDiagnosticRaw: json,
        sycmDiagnosticContext: {
          requestUrl,
          ...pageContext,
          capturedAt: new Date().toISOString()
        }
      });
      popup.location.href = pageUrl.href;
    } catch (error) {
      popup.document.body.innerHTML = `<p style="font:14px sans-serif;padding:20px;color:#b42318">${String(error.message)}</p>`;
      throw error;
    }
  };
  const ensureSycmEntryButton = () => {
    if (location.hostname !== "sycm.taobao.com") return;
    if (contentInstance.entryButtonInitializing || document.getElementById(ENTRY_BUTTON_ID)) return;
    contentInstance.entryButtonInitializing = true;
    let attempts = 0;
    const timer = setInterval(() => {
      const stopTimer = () => {
        clearInterval(timer);
        contentInstance.ownedTimers.delete(timer);
        contentInstance.entryButtonInitializing = false;
      };
      attempts++;
      if (document.getElementById(ENTRY_BUTTON_ID)) {
        stopTimer();
        return;
      }
      const ready = document.querySelector(".page-detail-content-wrapper") || document.querySelector("#flow-page-iframe");
      if (ready) {
        const button = document.createElement("button");
        button.id = ENTRY_BUTTON_ID;
        button.type = "button";
        button.innerHTML = "<span>使用<br>插件<br>查看<br>数据</span>";
        const originalEntry = document.getElementById("gm-sycm-btn-more-export");
        Object.assign(button.style, {
          position: "fixed", zIndex: "2147483647", top: "12px", left: originalEntry ? "52px" : "0",
          width: "48px", height: "108px", border: "2px solid #ff3b30", borderRadius: "8px",
          background: "#0c65fd", color: "#fff", cursor: "pointer", fontSize: "14px",
          fontWeight: "700", lineHeight: "22px", boxShadow: "0 2px 8px #0004"
        });
        button.addEventListener("click", async () => {
          button.disabled = true;
          try { await openSycmDetailWindow(); }
          catch (error) { alert(`打开诊断预览失败：${error.message}`); }
          finally { button.disabled = false; }
        });
        document.documentElement.append(button);
        stopTimer();
      } else if (attempts > 120) stopTimer();
    }, 500);
    contentInstance.ownedTimers.add(timer);
  };
  const previewMetricText = (record, key) => {
    const value = metricValue(record, key, ["clickRate", "leOrderRate", "lePayRate"].includes(key));
    if (value == null) return "";
    return ["clickRate", "leOrderRate", "lePayRate"].includes(key) ? `${(value * 100).toFixed(2)}%` : Number(value).toLocaleString("zh-CN");
  };
  const visibleDomTarget = (node) => {
    if (!node?.isConnected) return false;
    const rect = node.getBoundingClientRect?.();
    return Boolean(rect && rect.width > 0 && rect.height > 0);
  };
  const liveTargetForEntry = (entry) => {
    const ids = [...new Set([
      ...(entry?.combinedPositionIds || []),
      entry?.id
    ].filter(Boolean))];
    const candidates = ids.flatMap((id) => {
      try {
        return [...document.querySelectorAll(`[data-spmd="${CSS.escape(id)}"]`)];
      } catch (_) {
        return [];
      }
    });
    return [entry?.target, ...candidates].find(visibleDomTarget) ||
      candidates.find((node) => node?.isConnected) ||
      (entry?.target?.isConnected ? entry.target : null);
  };
  const renderDiagnosticMetric = (
    response,
    key,
    registry = buildDiagnosticRegistry(response, domRegistryResolver)
  ) => {
    document.querySelectorAll(".sycm-export-point,.sycm-export-block").forEach((node) => node.remove());
    document.querySelectorAll(".sycmDecorateDOMPoint").forEach((node) => {
      node.style.setProperty("display", "none", "important");
    });
    document.querySelectorAll(".sycmBlockPoint,.sycmDecorateSPMC").forEach((node) => {
      node.style.setProperty("display", "none", "important");
    });
    const data = response?.data || {};
    registry.visibleBlocks
      .flatMap((entry) => alignedExportableBlockPositions(entry, registry, activeCarouselPolicy))
      .forEach((entry) => {
      const position = entry.position;
      const target = liveTargetForEntry(entry);
      if (!target) return;
      const sourceTargets = entry.sourceTargets || [target];
      sourceTargets.forEach((node) => node.querySelectorAll(".sycmDecorateDOMPoint")
        .forEach((badge) => badge.style.setProperty("display", "none", "important")));
      if (getComputedStyle(target).position === "static") target.style.position = "relative";
      const badge = document.createElement("div");
      badge.className = "sycm-export-point";
      const metricText = previewMetricText(position, key);
      badge.textContent = metricText || "暂无数据";
      badge.classList.toggle("sycm-export-point-missing", !metricText);
      if (entry.combinedPositionIds) badge.title = `已合并：${entry.combinedPositionIds.join(" + ")}`;
      Object.assign(badge.style, {
        position: "absolute", top: "0", left: "0", padding: "4px 8px", fontSize: "12px",
        color: "#fff", background: "#ff5722", zIndex: "2147483644", pointerEvents: "none"
      });
      target.append(badge);
    });
    (data.blockData || []).forEach((block) => {
      const id = String(block?.id?.value || "");
      const wid = id.split("_").pop();
      const floor = document.querySelector(`#floorId-${CSS.escape(wid || "")}`);
      const target = floor?.querySelector(".module-wrapper") || floor;
      if (!target) return;
      if (getComputedStyle(target).position === "static") target.style.position = "relative";
      const frame = document.createElement("div");
      frame.className = "sycm-export-block";
      const value = previewMetricText(block, key) || "0";
      frame.innerHTML = `<span>模块合计[${value}]</span><small style="display:none"> 模块id:${wid}</small>`;
      Object.assign(frame.style, {
        position: "absolute", inset: "0", border: "2px solid #03a9f4", boxSizing: "border-box",
        zIndex: "2147483643", pointerEvents: "none"
      });
      Object.assign(frame.firstElementChild.style, {
        position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)",
        padding: "5px 10px", fontSize: "12px", color: "#000", background: "#fff",
        boxShadow: "0 0 10px #000", whiteSpace: "nowrap"
      });
      target.append(frame);
    });
    document.querySelectorAll("[id^='floorId-']").forEach((floor) => {
      if (floor.querySelector(".sycm-export-block")) return;
      const target = floor.querySelector(".module-wrapper") || floor;
      if (getComputedStyle(target).position === "static") target.style.position = "relative";
      const frame = document.createElement("div");
      frame.className = "sycm-export-block sycm-export-block-no-api";
      frame.innerHTML = "<span>模块合计[暂无诊断数据]</span>";
      Object.assign(frame.style, {
        position: "absolute", inset: "0", border: "2px dashed #f59e0b", boxSizing: "border-box",
        zIndex: "2147483643", pointerEvents: "none"
      });
      Object.assign(frame.firstElementChild.style, {
        position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)",
        padding: "5px 10px", fontSize: "12px", color: "#7c2d12", background: "#fff7ed",
        boxShadow: "0 0 8px #0005", whiteSpace: "nowrap"
      });
      target.append(frame);
    });
  };
  const renderActiveDiagnosticMetric = (response, registry) =>
    renderDiagnosticMetric(response, activeMetricKey, registry);
  const initSycmDetailPreview = async () => {
    if (location.hostname !== "market.m.taobao.com") return;
    if (contentInstance.detailPreviewInitialized || contentInstance.detailPreviewInitializing ||
        document.getElementById(TOOLBAR_ID)) return;
    contentInstance.detailPreviewInitializing = true;
    let response = null;
    try {
      let raw = window.name || "";
      if (raw.includes("nameStorage:")) raw = decodeURIComponent(raw).split("nameStorage:")[1].split("?wm_referrer=")[0];
      response = JSON.parse(raw);
    } catch (_) {}
    const stored = await chrome.storage.local.get(["sycmDiagnosticRaw", "sycmDiagnosticContext"]);
    const currentPageContext = currentDiagnosticPageContext();
    const storedContextMatches = Boolean(currentPageContext.pageId) && SycmPageContext.contextsMatch(
      stored.sycmDiagnosticContext,
      currentPageContext
    );
    if (!response?.data?.blockData && storedContextMatches) {
      response = stored.sycmDiagnosticRaw;
    }
    if (!response?.data?.blockData) {
      contentInstance.detailPreviewInitializing = false;
      return;
    }
    activeDiagnosticContext = storedContextMatches
      ? currentDiagnosticPageContext(stored.sycmDiagnosticContext)
      : currentPageContext;
    sycmDiagnosticData = response;
    let waitAttempts = 0;
    const wait = setInterval(() => {
      waitAttempts++;
      if (document.getElementById(TOOLBAR_ID)) {
        clearInterval(wait);
        contentInstance.ownedTimers.delete(wait);
        contentInstance.detailPreviewInitialized = true;
        contentInstance.detailPreviewInitializing = false;
        return;
      }
      if (waitAttempts > 120) {
        clearInterval(wait);
        contentInstance.ownedTimers.delete(wait);
        contentInstance.detailPreviewInitializing = false;
        return;
      }
      if (!document.querySelector(".module-list-wrapper")) return;
      clearInterval(wait);
      contentInstance.ownedTimers.delete(wait);
      contentInstance.detailPreviewInitialized = true;
      contentInstance.detailPreviewInitializing = false;
      let snapshot = null;
      let snapshotRegistry = null;
      const refreshSnapshot = (requestedPolicy = activeCarouselPolicy) => {
        activeCarouselPolicy = SycmCarouselPolicy.normalize(requestedPolicy);
        snapshotRegistry = buildDiagnosticRegistry(response, domRegistryResolver);
        snapshot = saveDiagnosticSnapshot(response, snapshotRegistry, activeCarouselPolicy);
        return snapshot;
      };
      let initialPageLoad = Promise.resolve(null);
      let refreshQueue = Promise.resolve();
      const refreshFromCurrentPage = (requestedPolicy = activeCarouselPolicy) => {
        const normalizedPolicy = SycmCarouselPolicy.normalize(requestedPolicy);
        const queuedRefresh = refreshQueue.then(async () => {
          activeCarouselPolicy = normalizedPolicy;
          await initialPageLoad;
          if (globalThis.SycmPageStructure?.waitForStablePage) {
            lastPageStability = await globalThis.SycmPageStructure.waitForStablePage({
              root: document,
              sampleMs: 250,
              stableSamples: 3,
              timeoutMs: 12000,
              traverse: false
            });
          }
          const context = (await chrome.storage.local.get("sycmDiagnosticContext")).sycmDiagnosticContext;
          if (context?.requestUrl && SycmPageContext.contextsMatch(context, currentDiagnosticPageContext())) {
            const currentRequestUrl = new URL(context.requestUrl);
            currentRequestUrl.searchParams.set("_", String(Date.now()));
            const result = await chrome.runtime.sendMessage({
              type: "REFRESH_DIAGNOSTIC_DATA",
              requestUrl: currentRequestUrl.href
            });
            if (result?.ok && result.json?.data?.blockData) {
              response = result.json;
              sycmDiagnosticData = response;
              await chrome.storage.local.set({
                sycmDiagnosticRaw: response,
                sycmDiagnosticContext: { ...context, capturedAt: new Date().toISOString() }
              });
              activeDiagnosticContext = currentDiagnosticPageContext(context);
            }
          }
          const refreshedSnapshot = refreshSnapshot(activeCarouselPolicy);
          renderActiveDiagnosticMetric(response, snapshotRegistry);
          return refreshedSnapshot;
        });
        refreshQueue = queuedRefresh.catch(() => {});
        return queuedRefresh;
      };
      refreshDiagnosticSnapshot = refreshFromCurrentPage;
      const bar = document.createElement("div");
      bar.id = TOOLBAR_ID;
      bar.innerHTML = `
        <button data-key="auto">暂停自动轮播</button>
        <button data-key="clickRate">点击率</button>
        <button data-key="clickUv">点击人数</button>
        <button class="active" data-key="clickCnt">点击量</button>
        <select>
          <option value="">查看引导数据</option>
          <option value="leOrderByrCnt">引导下单买家</option>
          <option value="leOrderAmt">引导下单金额</option>
          <option value="leOrderRate">引导下单转化率</option>
          <option value="lePayBuyerCnt">引导支付买家数</option>
          <option value="lePayAmt">引导支付金额</option>
          <option value="lePayRate">引导支付转化率</option>
          <option value="pageGuideCartByrCnt">引导加购人数</option>
        </select>
        <span class="audit"></span>
        <button data-action="diagnostic">诊断清单</button>
        <button data-action="table">表格预览</button>
        <button data-action="excel">填写文案并导出</button>`;
      const originalToolbar = document.getElementById("sycm-export-original-toolbar");
      const originalToolbarBottom = originalToolbar?.getBoundingClientRect?.().bottom || 0;
      Object.assign(bar.style, {
        position: "fixed", top: `${Math.max(0, originalToolbarBottom)}px`, left: "0", right: "0", zIndex: "2147483646",
        display: "flex", gap: "5px", flexWrap: "wrap", padding: "6px",
        background: "linear-gradient(90deg,#7f1d1d,#ef4444,#0866ff)", font: "12px sans-serif"
      });
      bar.querySelectorAll("button,select").forEach((node) => Object.assign(node.style, {
        border: "0", borderRadius: "5px", padding: "6px 9px", color: "#fff",
        background: node.dataset.action ? "#163d76" : "#bfbfbf", cursor: "pointer"
      }));
      const auditNode = bar.querySelector(".audit");
      Object.assign(auditNode.style, { color: "#fff", padding: "6px 7px", background: "#0005", borderRadius: "5px" });
      document.documentElement.append(bar);
      const spacer = document.createElement("div");
      spacer.id = SPACER_ID;
      const toolbarHeight = Math.max(70, bar.getBoundingClientRect().height);
      spacer.style.height = `${toolbarHeight}px`;
      spacer.style.width = "100%";
      spacer.style.pointerEvents = "none";
      document.body.insertBefore(spacer, document.body.firstChild);
      const moduleList = document.querySelector(".module-list-wrapper");
      if (moduleList) {
        moduleList.style.setProperty("margin-top", `${toolbarHeight}px`, "important");
        moduleList.scrollIntoView({ block: "start" });
        window.scrollBy(0, -toolbarHeight);
      }
      let rebindTimer = null;
      const isOwnedPreviewNode = (node) => {
        if (node?.nodeType !== Node.ELEMENT_NODE) return false;
        return node.matches?.(
          ".sycm-export-point,.sycm-export-block,#sycm-decoration-exporter-toolbar,#sycm-decoration-exporter-toolbar-spacer"
        ) || Boolean(node.closest?.(
          ".sycm-export-point,.sycm-export-block,#sycm-decoration-exporter-toolbar"
        ));
      };
      const dynamicDomObserver = new MutationObserver((mutations) => {
        const externalDomChanged = mutations.some((mutation) => {
          if (isOwnedPreviewNode(mutation.target)) return false;
          if (mutation.type === "attributes") return true;
          return [...mutation.addedNodes, ...mutation.removedNodes]
            .some((node) => !isOwnedPreviewNode(node));
        });
        if (!externalDomChanged || !snapshotRegistry) return;
        clearTimeout(rebindTimer);
        rebindTimer = setTimeout(() => {
          renderActiveDiagnosticMetric(response, snapshotRegistry);
        }, 80);
      });
      dynamicDomObserver.observe(moduleList || document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "style"]
      });
      contentInstance.addOwnedCleanup(() => {
        dynamicDomObserver.disconnect();
        clearTimeout(rebindTimer);
      });
      const updateAudit = () => {
        if (!snapshot) return;
        const excludedFloorText = snapshot.audit.excludedDomFloors
          ? `，已过滤伪模块 ${snapshot.audit.excludedDomFloors}`
          : "";
        auditNode.textContent = `大模块 ${snapshot.audit.matchedBlocks}（接口有数据 ${snapshot.audit.apiMatchedBlocks}${excludedFloorText}） · 子模块 ${snapshot.audit.includedPositions}（页面唯一节点 ${snapshot.audit.domPositionCount}，接口定位 ${snapshot.audit.matchedPositions}） · Excel ${snapshot.audit.excelRows} 行`;
      };
      refreshSnapshot();
      updateAudit();
      if (globalThis.SycmPageStructure?.waitForStablePage) {
        initialPageLoad = globalThis.SycmPageStructure.waitForStablePage({
          root: document,
          sampleMs: 250,
          stableSamples: 3,
          timeoutMs: 12000,
          traverse: true
        }).then((result) => {
          lastPageStability = result;
          refreshSnapshot();
          updateAudit();
          renderActiveDiagnosticMetric(response, snapshotRegistry);
          return result;
        }).catch(() => null);
      }
      bar.addEventListener("click", async (event) => {
        const button = event.target.closest("button");
        if (!button) return;
        if (button.dataset.key === "auto") {
          button.disabled = true;
          button.textContent = "自动轮播由页面控制";
          return;
        }
        if (button.dataset.key) {
          await refreshFromCurrentPage();
          updateAudit();
          activeMetricKey = button.dataset.key;
          bar.querySelectorAll("button[data-key]").forEach((item) => { item.style.background = "#bfbfbf"; });
          button.style.background = "#03a9f4";
          renderActiveDiagnosticMetric(response, snapshotRegistry);
        } else if (button.dataset.action === "table") {
          await refreshFromCurrentPage();
          updateAudit();
          chrome.storage.local.set({ sycmExportSnapshot: snapshot }, () => {
            chrome.runtime.sendMessage({ type: "OPEN_PREVIEW" });
          });
        } else if (button.dataset.action === "diagnostic") {
          await refreshFromCurrentPage();
          updateAudit();
          const reportRegistry = snapshotRegistry;
          const report = {
            generatedAt: new Date().toISOString(),
            pageUrl: location.href,
            audit: snapshot.audit,
            modules: reportRegistry.visibleBlocks.map((entry) => ({
              blockId: entry.id,
              widgetId: entry.wid,
              matchedOnPage: entry.matched,
              excludedFromExcel: isProductIdDetailBlock(entry),
              structureName: entry.structureName,
              positions: alignedExportableBlockPositions(entry, reportRegistry, activeCarouselPolicy).map((position) => ({
                positionId: position.id,
                combinedPositionIds: position.combinedPositionIds || [],
                matchedOnPage: position.matched,
                officialAggregateAligned: Boolean(position.hierarchy?.officialAggregateAligned),
                officialMetricSourceIds: position.hierarchy?.officialMetricSourceIds || [],
                itemName: position.itemName,
                description: position.description,
                metrics: {
                  itemClickUsers: metricValue(position.position, "clickUv"),
                  itemPayUsers: metricValue(position.position, "lePayBuyerCnt"),
                  itemClickRate: metricValue(position.position, "clickRate", true),
                  itemPayConversionRate: metricValue(position.position, "lePayRate", true)
                }
              }))
            }))
          };
          const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], { type: "application/json" }));
          const link = document.createElement("a");
          link.href = url;
          link.download = "装修诊断模块匹配清单.json";
          link.click();
          setTimeout(() => URL.revokeObjectURL(url), 3000);
        } else if (button.dataset.action === "excel") {
          await refreshFromCurrentPage();
          updateAudit();
          chrome.storage.local.set({ sycmExportSnapshot: snapshot }, () => {
            chrome.runtime.sendMessage({ type: "OPEN_PREVIEW" });
          });
        }
      });
      bar.querySelector("select").addEventListener("change", async (event) => {
        if (event.target.value) {
          await refreshFromCurrentPage();
          updateAudit();
          activeMetricKey = event.target.value;
          renderActiveDiagnosticMetric(response, snapshotRegistry);
        }
      });
      renderActiveDiagnosticMetric(response, snapshotRegistry);
    }, 300);
    contentInstance.ownedTimers.add(wait);
  };
  contentInstance.activate = () => {
    ensureSycmEntryButton();
    initSycmDetailPreview();
  };
  const collect = () => {
    const rows = SycmDataModel.dedupe(domFallback());
    lastSnapshot = { ...metadata(), rows, networkRecords: 0 };
    return lastSnapshot;
  };

  const removeVisualPreview = () => {
    visualPreviewCleanup?.();
    visualPreviewCleanup = null;
    visualPreview?.remove();
    visualPreview = null;
    document.documentElement.classList.remove("sycm-export-preview-active");
  };
  const moduleCandidates = () => {
    const selectors = [
      "[data-module-id]", "[data-widget-id]", "[data-modid]",
      "[class*='module-wrap']", "[class*='module-item']", "[class*='shop-module']",
      "section", "a[href]", "button", "[role='button']"
    ];
    const raw = [...new Set(selectors.flatMap((selector) => [...document.querySelectorAll(selector)]))];
    return raw.filter((node) => {
      if (node.closest(`#${VISUAL_ROOT_ID}`)) return false;
      const rect = node.getBoundingClientRect();
      if (rect.width < 48 || rect.height < 28 || rect.width > innerWidth * 1.2) return false;
      if (rect.bottom < 0 || rect.top > document.documentElement.scrollHeight) return false;
      return getComputedStyle(node).visibility !== "hidden" && getComputedStyle(node).display !== "none";
    }).sort((a, b) => {
      const ar = a.getBoundingClientRect();
      const br = b.getBoundingClientRect();
      return (ar.top + scrollY) - (br.top + scrollY) || (ar.left + scrollX) - (br.left + scrollX);
    }).filter((node, index, list) => {
      const rect = node.getBoundingClientRect();
      return !list.slice(0, index).some((previous) => {
        const prev = previous.getBoundingClientRect();
        return Math.abs(prev.left - rect.left) < 3 && Math.abs(prev.top - rect.top) < 3 &&
          Math.abs(prev.width - rect.width) < 3 && Math.abs(prev.height - rect.height) < 3;
      });
    }).slice(0, 160);
  };
  const activateVisualPreview = (snapshot) => {
    removeVisualPreview();
    const root = document.createElement("div");
    root.id = VISUAL_ROOT_ID;
    const shadow = root.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host{all:initial}.bar{position:fixed;z-index:2147483647;top:0;left:0;right:0;min-height:72px;padding:8px 14px;background:linear-gradient(90deg,#7c151c,#ec4b27 45%,#1268f3);color:#fff;font:13px "Microsoft YaHei UI",sans-serif;box-shadow:0 2px 10px #0005;display:flex;align-items:center;gap:14px;flex-wrap:wrap}
        .title{font-size:16px;font-weight:700}.stat{padding:6px 9px;border-radius:6px;background:#ffffff2b}.check{display:flex;align-items:center;gap:5px}.actions{margin-left:auto;display:flex;gap:8px}
        button{border:1px solid #fff8;border-radius:6px;padding:8px 12px;background:#fff;color:#164a9c;font-weight:700;cursor:pointer}button.close{background:#0003;color:#fff}
        .layer{position:absolute;z-index:2147483645;inset:0;pointer-events:none}.box{position:absolute;border:2px solid #ff6b35;background:#ff6b3512;pointer-events:none;min-width:24px;min-height:20px}
        .box.off{border-color:#94a3b8;background:#94a3b81a;opacity:.55}.tag{position:absolute;left:0;top:0;transform:translateY(-100%);max-width:230px;padding:4px 7px;background:#ff5a25;color:#fff;font:12px "Microsoft YaHei UI",sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:auto;cursor:pointer;border-radius:4px 4px 0 0}
        .box.off .tag{background:#64748b}.tag input{vertical-align:middle;margin:0 5px 0 0}
      </style>
      <div class="bar">
        <span class="title">页面数据预览</span>
        <label class="check"><input class="all" type="checkbox" checked> 全选页面模块</label>
        <span class="stat rows"></span><span class="stat selected"></span><span class="stat captured"></span>
        <div class="actions"><button class="table">进入表格预览</button><button class="close">退出预览</button></div>
      </div>
      <div class="layer"></div>`;
    document.documentElement.append(root);
    document.documentElement.classList.add("sycm-export-preview-active");
    const layer = shadow.querySelector(".layer");
    const candidates = moduleCandidates();
    const groupNames = [...new Set(snapshot.rows.map((row) => row.structureName || "未命名模块"))];
    const boxes = candidates.map((node, index) => {
      const name = groupNames[index] || node.getAttribute("aria-label") || node.textContent?.trim().slice(0, 28) || `页面区域 ${index + 1}`;
      const box = document.createElement("div");
      box.className = "box";
      box.dataset.name = name;
      box.innerHTML = `<label class="tag"><input type="checkbox" checked>${index + 1}. ${name}</label>`;
      layer.append(box);
      return { node, box, checkbox: box.querySelector("input"), name };
    });
    const position = () => boxes.forEach(({ node, box }) => {
      const rect = node.getBoundingClientRect();
      Object.assign(box.style, {
        left: `${rect.left + scrollX}px`, top: `${rect.top + scrollY}px`,
        width: `${rect.width}px`, height: `${rect.height}px`
      });
    });
    const sync = () => {
      const activeNames = new Set(boxes.filter((item) => item.checkbox.checked).map((item) => item.name));
      boxes.forEach((item) => item.box.classList.toggle("off", !item.checkbox.checked));
      if (groupNames.length) snapshot.rows.forEach((row) => {
        if (activeNames.has(row.structureName)) row.selected = true;
        else if (groupNames.includes(row.structureName)) row.selected = false;
      });
      shadow.querySelector(".selected").textContent = `已选 ${boxes.filter((item) => item.checkbox.checked).length}/${boxes.length} 个页面区域`;
      const all = shadow.querySelector(".all");
      const selectedCount = boxes.filter((item) => item.checkbox.checked).length;
      all.checked = selectedCount === boxes.length && boxes.length > 0;
      all.indeterminate = selectedCount > 0 && selectedCount < boxes.length;
      chrome.storage.local.set({ sycmExportSnapshot: snapshot });
    };
    boxes.forEach((item) => item.checkbox.addEventListener("change", sync));
    shadow.querySelector(".all").addEventListener("change", (event) => {
      boxes.forEach((item) => { item.checkbox.checked = event.target.checked; });
      sync();
    });
    shadow.querySelector(".table").addEventListener("click", () => {
      chrome.storage.local.set({ sycmExportSnapshot: snapshot }, () => {
        chrome.runtime.sendMessage({ type: "OPEN_PREVIEW" });
      });
    });
    shadow.querySelector(".close").addEventListener("click", removeVisualPreview);
    shadow.querySelector(".rows").textContent = `识别 ${snapshot.rows.length} 行诊断数据`;
    shadow.querySelector(".captured").textContent = `接口 ${snapshot.networkRecords || 0} 条`;
    addEventListener("scroll", position, { passive: true });
    addEventListener("resize", position, { passive: true });
    visualPreviewCleanup = contentInstance.addOwnedCleanup(() => {
      removeEventListener("scroll", position);
      removeEventListener("resize", position);
    });
    position();
    sync();
    visualPreview = root;
    return { boxes: boxes.length };
  };

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "GET_DIAGNOSTIC_PAGE_CONTEXT") {
      sendResponse({
        ok: true,
        pageContext: activeDiagnosticContext || currentDiagnosticPageContext()
      });
      return;
    }
    if (message?.type === "REFRESH_DIAGNOSTIC_SNAPSHOT") {
      if (message.pageContext && !SycmPageContext.contextsMatch(
        activeDiagnosticContext || currentDiagnosticPageContext(),
        message.pageContext
      )) {
        sendResponse({ ok: false, error: "当前预览窗口与请求的店铺、页面或日期上下文不一致" });
        return;
      }
      if (!refreshDiagnosticSnapshot) {
        sendResponse({ ok: false, error: "当前店铺预览尚未完成初始化" });
        return;
      }
      const policy = SycmCarouselPolicy.normalize(message.carouselPolicy || activeCarouselPolicy);
      refreshDiagnosticSnapshot(policy)
        .then(async (snapshot) => {
          await chrome.storage.local.set({ sycmExportSnapshot: snapshot });
          sendResponse({
            ok: true,
            rowCount: snapshot?.rows?.length || 0,
            carouselPolicy: snapshot?.audit?.carouselPolicy || policy,
            pageStructureComplete: snapshot?.audit?.pageStructureComplete !== false,
            unstableModuleIds: snapshot?.audit?.unstableModuleIds || []
          });
        })
        .catch((error) => sendResponse({ ok: false, error: String(error?.message || error) }));
      return true;
    }
    if (message?.type === "COLLECT_SYCM_DATA" || message?.type === "ACTIVATE_PAGE_PREVIEW") {
      if (!TARGET_RE.test(location.hostname)) {
        sendResponse({ ok: false, error: "当前页面不是支持的生意参谋或淘宝装修页面" });
        return;
      }
      if (message.type === "ACTIVATE_PAGE_PREVIEW" && location.hostname === "sycm.taobao.com") {
        ensureSycmEntryButton();
        sendResponse({ ok: true, mode: "sycm-entry", rowCount: 0, networkRecords: 0, pageRegions: 0 });
        return;
      }
      if (message.type === "ACTIVATE_PAGE_PREVIEW" && location.hostname === "market.m.taobao.com") {
        initSycmDetailPreview();
        sendResponse({ ok: true, mode: "sycm-detail", rowCount: lastSnapshot?.rows?.length || 0, networkRecords: 1, pageRegions: 0 });
        return;
      }
      const currentSnapshot = collect();
      chrome.storage.local.get("sycmExportSnapshot", (stored) => {
        const previous = stored.sycmExportSnapshot;
        const snapshot = currentSnapshot.rows.length ? currentSnapshot :
          (previous?.rows?.length ? { ...previous, pageUrl: location.href, pageTitle: document.title } : currentSnapshot);
        lastSnapshot = snapshot;
        chrome.storage.local.set({ sycmExportSnapshot: snapshot }, () => {
          const pagePreview = message.type === "ACTIVATE_PAGE_PREVIEW" ? activateVisualPreview(snapshot) : { boxes: 0 };
          sendResponse({ ok: true, rowCount: snapshot.rows.length, networkRecords: snapshot.networkRecords, pageRegions: pagePreview.boxes });
        });
      });
      return true;
    }
    if (message?.type === "GET_LAST_SNAPSHOT") sendResponse({ ok: true, snapshot: lastSnapshot });
  });
  contentInstance.activate();
})();
