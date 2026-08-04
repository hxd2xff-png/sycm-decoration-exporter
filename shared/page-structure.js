(() => {
  const valueId = (record) => String(record?.id?.value ?? record?.id ?? "");
  const widgetId = (blockId) => String(blockId).split("_").pop() || "";
  const suffixOf = (positionId) => String(positionId).split("_").pop() || "";
  const semantic = (positionId) => {
    const suffix = suffixOf(positionId);
    let match = suffix.match(/^pop(\d+)$/);
    if (match) return { role: "level1-touchpoint", level1: Number(match[1]), level2: null };
    match = suffix.match(/^lhzlb(\d+)$/);
    if (match) return { role: "carousel-content", level1: Number(match[1]), level2: null };
    match = suffix.match(/^twopop(\d+)pop(\d+)$/);
    if (match) return { role: "level2-touchpoint", level1: Number(match[1]), level2: Number(match[2]) };
    match = suffix.match(/^lbtwo(\d+)lb(.+)$/);
    if (match) return { role: "level2-content", level1: Number(match[1]), level2Token: match[2] };
    match = suffix.match(/^lb(?!two)(.+)$/);
    if (match) return { role: "legacy-level2-content", token: match[1] };
    return { role: "content", level1: null, level2: null };
  };
  const nodeName = (node, fallback) => node?.getAttribute?.("data-gmname") ||
    node?.getAttribute?.("data-title") || node?.getAttribute?.("title") ||
    node?.getAttribute?.("aria-label") || fallback;
  const INTERACTIVE_SELECTOR = "a[href],button,[role='button'],[onclick]";
  const nodeDomFacts = (node) => {
    const rawRect = node?.getBoundingClientRect?.();
    const lastRect = rawRect && rawRect.width > 0 && rawRect.height > 0
      ? {
        left: Number(rawRect.left ?? rawRect.x),
        top: Number(rawRect.top ?? rawRect.y),
        width: Number(rawRect.width),
        height: Number(rawRect.height)
      }
      : null;
    return {
      hasImage: Boolean(node?.matches?.("img") || node?.querySelector?.("img")),
      interactive: Boolean(
      node?.matches?.(INTERACTIVE_SELECTOR) ||
      node?.querySelector?.(INTERACTIVE_SELECTOR) ||
      node?.closest?.(INTERACTIVE_SELECTOR)
      ),
      lastRect
    };
  };
  const logicalKey = (positionId, name) => {
    const info = semantic(positionId);
    return [info.role, info.level1 ?? "", info.level2 ?? info.level2Token ?? info.token ?? "", name || positionId].join("|");
  };
  const isCarouselRole = (role) => [
    "level1-touchpoint", "carousel-content", "level2-touchpoint",
    "level2-content", "legacy-level2-content"
  ].includes(role);
  const naturalToken = (value) => {
    const match = String(value ?? "").match(/^(\d+)/);
    return match ? Number(match[1]) : Number.MAX_SAFE_INTEGER;
  };
  const carouselOrder = (node) => {
    const isLevel1Touchpoint = node.role === "level1-touchpoint";
    const roleOrder = node.role === "level2-touchpoint" ? 0 : 1;
    return [
      node.level1 ?? 0,
      isLevel1Touchpoint ? 0 : 1,
      isLevel1Touchpoint ? -1 : (node.level2 ?? naturalToken(node.level2Token ?? node.token)),
      isLevel1Touchpoint ? 0 : roleOrder,
      node.pageOrder
    ];
  };
  const compareCarouselNodes = (left, right) => {
    const a = carouselOrder(left);
    const b = carouselOrder(right);
    for (let index = 0; index < a.length; index++) {
      if (a[index] !== b[index]) return a[index] - b[index];
    }
    return 0;
  };
  const orderLogicalNodes = (nodes) => {
    const ordered = [];
    let carouselSegment = [];
    const flush = () => {
      if (!carouselSegment.length) return;
      ordered.push(...carouselSegment.sort(compareCarouselNodes));
      carouselSegment = [];
    };
    nodes.forEach((node) => {
      if (isCarouselRole(node.role)) carouselSegment.push(node);
      else {
        flush();
        ordered.push(node);
      }
    });
    flush();
    return ordered.map((node, pageOrder) => ({ ...node, pageOrder }));
  };
  const enrichLegacyHierarchy = (nodes) => {
    const knownLevel1 = nodes
      .filter((node) => node.role === "level1-touchpoint" && Number.isInteger(node.level1))
      .map((node) => node.level1)
      .sort((a, b) => String(b).length - String(a).length || a - b);
    return nodes.map((node) => {
      if (node.role !== "legacy-level2-content") return node;
      const token = String(node.token ?? "");
      const level1 = knownLevel1.find((index) => token.startsWith(String(index)));
      if (level1 == null) return node;
      return {
        ...node,
        level1,
        level2Token: token.slice(String(level1).length) || "0"
      };
    });
  };
  const scanMemory = new Map();
  let scanMemoryScope = "";
  const currentPageScope = () => {
    try {
      const url = new URL(location.href);
      return `${url.origin}${url.pathname}?pageId=${url.searchParams.get("pageId") || ""}`;
    } catch (_) {
      return "test-page";
    }
  };
  const topLevelFloors = (root = document) => {
    const candidates = [...root.querySelectorAll("[id^='floorId-']")];
    const candidateSet = new Set(candidates);
    return candidates.filter((floor) => {
      let ancestor = floor.parentElement;
      while (ancestor) {
        if (candidateSet.has(ancestor)) return false;
        ancestor = ancestor.parentElement;
      }
      return true;
    });
  };
  const ownerFloorForPosition = (positionId, floors) => {
    const tokens = String(positionId || "").split("_");
    return floors.find((floor) => tokens.includes(floor.id.replace("floorId-", ""))) || null;
  };
  const nearestTopLevelFloor = (node, floorSet) => {
    let current = node?.parentElement || null;
    while (current) {
      if (floorSet.has(current)) return current;
      current = current.parentElement;
    }
    return null;
  };
  const scan = (root = document) => {
    const scope = currentPageScope();
    if (scope !== scanMemoryScope) {
      scanMemory.clear();
      scanMemoryScope = scope;
    }
    const floors = topLevelFloors(root);
    const floorSet = new Set(floors);
    const logicalByBlock = new Map(floors.map((floor) => [
      floor.id.replace("floorId-", ""),
      new Map()
    ]));
    [...root.querySelectorAll("[data-spmd]")].forEach((node, domOrder) => {
      const positionId = String(node.getAttribute("data-spmd") || "");
      if (!positionId) return;
      const floor = nearestTopLevelFloor(node, floorSet) || ownerFloorForPosition(positionId, floors);
      if (!floor) return;
      const stableBlockId = floor.id.replace("floorId-", "");
      const logical = logicalByBlock.get(stableBlockId);
      const name = nodeName(node, positionId);
      const key = logicalKey(positionId, name);
      const existing = logical.get(key);
      const domFacts = nodeDomFacts(node);
      if (existing) {
        existing.targets.push(node);
        existing.sourcePositionIds.push(positionId);
        existing.hasImage ||= domFacts.hasImage;
        existing.interactive ||= domFacts.interactive;
        return;
      }
      logical.set(key, {
        stableBlockId,
        sourceBlockId: "",
        stablePositionId: suffixOf(positionId),
        sourcePositionIds: [positionId],
        positionId,
        itemName: name,
        pageOrder: domOrder,
        targets: [node],
        ...domFacts,
        ...semantic(positionId)
      });
    });
    return floors.map((floor, moduleOrder) => {
      const stableBlockId = floor.id.replace("floorId-", "");
      const logical = logicalByBlock.get(stableBlockId) || new Map();
      if (!scanMemory.has(stableBlockId)) scanMemory.set(stableBlockId, new Map());
      const remembered = scanMemory.get(stableBlockId);
      logical.forEach((node, key) => {
        remembered.set(key, { ...node, targets: [] });
      });
      const currentKeys = new Set(logical.keys());
      const accumulated = [
        ...logical.values(),
        ...[...remembered.entries()]
          .filter(([key]) => !currentKeys.has(key))
          .map(([, node]) => ({ ...node, targets: [], transientRemembered: true }))
      ];
      return {
        stableBlockId,
        floorId: floor.id,
        moduleOrder,
        floor,
        nodes: orderLogicalNodes(enrichLegacyHierarchy(
          accumulated.sort((a, b) => a.pageOrder - b.pageOrder)
        ))
      };
    });
  };
  const blockDescriptors = (apiBlocks) => (apiBlocks || []).map((block, index) => {
    const id = valueId(block);
    return { id, wid: widgetId(id), block, index };
  });
  const ownerForPosition = (positionId, blocks, floorWid = "") => {
    if (floorWid) {
      const exactFloor = blocks.find((block) => block.wid === String(floorWid));
      if (exactFloor) return exactFloor;
    }
    return [...blocks]
      .filter((block) => positionId === block.id || positionId.startsWith(`${block.id}_`))
      .sort((a, b) => b.id.length - a.id.length)[0] || null;
  };
  const POSITION_METRIC_KEYS = [
    "clickCnt", "clickUv", "lePayBuyerCnt", "leOrderByrCnt", "leOrderAmt",
    "lePayAmt", "clickRate", "leOrderRate", "lePayRate"
  ];
  const hasPositionMetrics = (position) => POSITION_METRIC_KEYS.some((key) => {
    const metric = position?.[key];
    return metric?.value != null || (metric != null && typeof metric !== "object");
  });
  const filterRedundantImagePlaceholders = (nodes = []) => {
    const hasMeaningfulSibling = nodes.some((node) =>
      isCarouselRole(node.role) || node.interactive || !node.hasImage || hasPositionMetrics(node.position)
    );
    if (!hasMeaningfulSibling) return nodes;
    return nodes.filter((node) => !(
      node.role === "content" &&
      node.hasImage &&
      !node.interactive &&
      !hasPositionMetrics(node.position)
    ));
  };
  const reconcile = ({ pageModules = [], apiBlocks = [], apiPositions = [] }) => {
    const blocks = blockDescriptors(apiBlocks);
    const apiEntries = (apiPositions || []).map((position, index) => {
      const id = valueId(position);
      return { id, position, index, owner: ownerForPosition(id, blocks) };
    }).filter((entry) => entry.id);
    const apiById = new Map();
    apiEntries.forEach((entry) => {
      if (!apiById.has(entry.id)) apiById.set(entry.id, []);
      apiById.get(entry.id).push(entry);
    });
    const usedApi = new Set();
    const modules = pageModules.map((pageModule) => {
      const block = blocks.find((entry) => entry.wid === String(pageModule.stableBlockId)) || null;
      const nodes = pageModule.nodes.map((node) => {
        const candidates = apiById.get(node.positionId) || [];
        const match = candidates.find((entry) => !usedApi.has(entry)) || candidates[0] || null;
        if (match) usedApi.add(match);
        return {
          ...node,
          sourceBlockId: block?.id || match?.owner?.id || "",
          stableBlockId: pageModule.stableBlockId,
          position: match?.position || null,
          apiIndex: match?.index ?? null,
          warningCode: match ? "" : "missing-api-data",
          warning: match ? "" : "页面内容存在，当前接口暂无对应指标"
        };
      });
      return {
        ...pageModule,
        sourceBlockId: block?.id || "",
        block: block?.block || null,
        nodes: filterRedundantImagePlaceholders(nodes)
      };
    });
    return {
      modules,
      unmatchedApiPositions: apiEntries.filter((entry) => !usedApi.has(entry)).map((entry) => entry.id),
      pageLogicalRows: modules.reduce((sum, module) => sum + module.nodes.length, 0)
    };
  };
  const moduleSignature = (module) => [
    module.stableBlockId,
    ...(module.nodes || []).map((node) => [
      node.stablePositionId || node.positionId,
      node.role || "content",
      node.level1 ?? "",
      node.level2 ?? node.level2Token ?? "",
      node.itemName || ""
    ].join(":"))
  ].join("|");
  const signatures = (modules) => new Map((modules || []).map((module) => [
    String(module.stableBlockId), moduleSignature(module)
  ]));
  const signatureMapsEqual = (left, right) => left.size === right.size &&
    [...left].every(([key, value]) => right.get(key) === value);
  const waitForStablePage = async ({
    root = document,
    scanPage = scan,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    sampleMs = 250,
    stableSamples = 3,
    timeoutMs = 12000,
    traverse = true
  } = {}) => {
    const startedAt = Date.now();
    const previousScroll = typeof scrollY === "number" ? scrollY : null;
    if (traverse) {
      const traversedModuleIds = new Set();
      while (Date.now() - startedAt <= timeoutMs) {
        const discovered = scanPage(root);
        const nextModule = discovered.find((module, index) => {
          const moduleId = String(module.stableBlockId || module.floorId || (module.moduleOrder ?? index));
          if (traversedModuleIds.has(moduleId)) return false;
          traversedModuleIds.add(moduleId);
          return true;
        });
        if (!nextModule) break;
        nextModule.floor?.scrollIntoView?.({ block: "center" });
        await sleep(Math.min(120, sampleMs));
      }
      if (previousScroll != null && typeof scrollTo === "function") scrollTo(0, previousScroll);
    }
    let previous = new Map();
    let stableCount = 0;
    let modules = [];
    while (Date.now() - startedAt <= timeoutMs) {
      modules = scanPage(root);
      const current = signatures(modules);
      stableCount = signatureMapsEqual(previous, current) && current.size > 0 ? stableCount + 1 : 0;
      if (stableCount >= stableSamples) {
        return { complete: true, modules, signatures: Object.fromEntries(current), unstableModuleIds: [] };
      }
      previous = current;
      await sleep(sampleMs);
    }
    return {
      complete: false,
      modules,
      signatures: Object.fromEntries(previous),
      unstableModuleIds: modules.map((module) => String(module.stableBlockId))
    };
  };
  globalThis.SycmPageStructure = {
    scan, reconcile, semantic, ownerForPosition, logicalKey,
    moduleSignature, signatures, signatureMapsEqual, waitForStablePage,
    orderLogicalNodes, enrichLegacyHierarchy, nodeDomFacts,
    hasPositionMetrics, filterRedundantImagePlaceholders,
    topLevelFloors, ownerFloorForPosition
  };
})();
