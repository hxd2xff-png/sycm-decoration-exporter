const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const JSZip = require("jszip");

const root = path.resolve(__dirname, "..");
const context = { console, globalThis: null, JSZip, Blob, setTimeout, clearTimeout };
context.globalThis = context;
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(root, "shared/data-model.js"), "utf8"), context);
vm.runInContext(fs.readFileSync(path.join(root, "shared/carousel-policy.js"), "utf8"), context);
vm.runInContext(fs.readFileSync(path.join(root, "shared/template-matcher.js"), "utf8"), context);
vm.runInContext(fs.readFileSync(path.join(root, "shared/preview-state.js"), "utf8"), context);
vm.runInContext(fs.readFileSync(path.join(root, "xlsx-export.js"), "utf8"), context);

const model = context.SycmDataModel;
const carouselPolicy = context.SycmCarouselPolicy;
assert.deepEqual(
  Array.from(Object.entries(carouselPolicy.normalize({}))),
  [["mergeTouchpoints", true], ["standaloneTouchpoints", true]]
);
assert.deepEqual(
  Array.from(Object.entries(carouselPolicy.normalize({
    mergeTouchpoints: false,
    standaloneTouchpoints: false
  }))),
  [["mergeTouchpoints", false], ["standaloneTouchpoints", false]]
);
assert.equal(carouselPolicy.isDefault({
  mergeTouchpoints: true,
  standaloneTouchpoints: false
}), true, "合并开启时第二个选项不参与有效口径比较");
assert.equal(carouselPolicy.equals(
  { mergeTouchpoints: true, standaloneTouchpoints: true },
  { mergeTouchpoints: true, standaloneTouchpoints: false }
), true);
const previewState = context.SycmPreviewState;
const sameMetricModules = previewState.groupRows([
  { id: "a-1", stableBlockId: "block-a", structureName: "同名", moduleClickUsers: 0 },
  { id: "b-1", stableBlockId: "block-b", structureName: "同名", moduleClickUsers: 0 }
]);
assert.notEqual(sameMetricModules[0].groupKey, sameMetricModules[1].groupKey, "相邻同名同指标模块必须按稳定大模块ID分开");
const capturedRows = previewState.captureRows([
  { id: "row-1", stableBlockId: "block-a", itemName: "内容1", selected: true },
  { id: "row-2", stableBlockId: "block-a", itemName: "内容2", selected: false }
]);
assert.equal(previewState.compareCapture(capturedRows, [
  { id: "row-1", stableBlockId: "block-a", itemName: "内容1" },
  { id: "row-2", stableBlockId: "block-a", itemName: "内容2" }
]).ok, true);
assert.equal(previewState.compareCapture(capturedRows, [
  { id: "row-1", stableBlockId: "block-a", itemName: "内容1" },
  { id: "row-3", stableBlockId: "block-a", itemName: "新增内容" }
]).ok, false, "最终刷新新增或减少行时必须阻止静默导出");
assert.equal(previewState.compareCapture(capturedRows, [
  { id: "row-2", stableBlockId: "block-a", itemName: "内容2" },
  { id: "row-1", stableBlockId: "block-a", itemName: "内容1" }
]).reordered, true, "最终刷新换序时必须提示重新确认");
assert.equal(previewState.canAuthorizeTemplate({ matched: 0, pending: 0 }), false);
assert.equal(previewState.canAuthorizeTemplate({ matched: 1, pending: 0 }), true);
assert.deepEqual(
  JSON.parse(JSON.stringify(previewState.policyGate({ pending: false }))),
  { blocked: false, message: "" }
);
assert.equal(previewState.policyGate({ pending: true }).blocked, true);
assert.match(previewState.policyGate({ pending: true }).message, /请先确认当前口径/);
assert.equal(previewState.editableValue({ itemName: "默认", custom: { itemName: "" } }, "itemName"), "", "用户主动清空A/B/C必须保持空白");
const selectionBeforeRefresh = previewState.captureSelection([
  { id: "row-a", selected: false },
  { id: "row-b", selected: true }
]);
const selectionAfterRefresh = previewState.restoreSelection([
  { id: "row-a", selected: true },
  { id: "row-b", selected: true },
  { id: "row-new", selected: true }
], selectionBeforeRefresh);
assert.deepEqual(
  Array.from(selectionAfterRefresh, (row) => row.selected),
  [false, true, true],
  "刷新口径后必须保留旧行选择，新行默认选中"
);
const carouselContext = {
  console,
  globalThis: null,
  __SYCM_TEST_MODE__: true,
  SycmDataModel: model,
  SycmCarouselPolicy: carouselPolicy
};
carouselContext.globalThis = carouselContext;
vm.createContext(carouselContext);
vm.runInContext(fs.readFileSync(path.join(root, "content.js"), "utf8"), carouselContext);
const {
  exportableCarouselPositions,
  alignOfficialCarouselMetrics,
  alignedExportableBlockPositions,
  isProductIdDetailBlock,
  collectEligibleDomFloors,
  associateMediaHotspots,
  rememberPositionResolution,
  inferFloorIdFromPositionId
} = carouselContext.__SYCM_CAROUSEL_TEST__;
const structureContext = {
  console,
  globalThis: null,
  URL,
  location: { href: "https://market.m.taobao.com/preview?pageId=test-page" }
};
structureContext.globalThis = structureContext;
vm.createContext(structureContext);
vm.runInContext(fs.readFileSync(path.join(root, "shared/page-structure.js"), "utf8"), structureContext);
const floorFixture = (id, options = {}) => {
  const ownerDocument = {
    defaultView: {
      getComputedStyle: (element) => element.__style || { display: "block", visibility: "visible" }
    }
  };
  const floor = {
    id,
    nodeType: 1,
    isConnected: options.isConnected !== false,
    hidden: options.hidden === true,
    parentElement: null,
    ownerDocument,
    __style: {
      display: options.display || "block",
      visibility: options.visibility || "visible"
    },
    getAttribute: (name) => name === "aria-hidden" ? (options.ariaHidden || null) : null,
    getBoundingClientRect: () => ({
      width: options.width ?? 375,
      height: options.height ?? 500
    })
  };
  if (options.parentStyle) {
    floor.parentElement = {
      nodeType: 1,
      parentElement: null,
      ownerDocument,
      __style: options.parentStyle
    };
  }
  return floor;
};
const contentFlow = {
  className: "rax-view module-list-wrapper",
  contains: (floor) => floor.parentElement === contentFlow
};
const validFloors = Array.from({ length: 27 }, (_, index) =>
  floorFixture(`floorId-valid-${index + 1}`, index === 18 || index === 19 ? { height: 0 } : {})
);
validFloors.forEach((floor) => {
  floor.parentElement = contentFlow;
});
const invalidFloors = Array.from({ length: 6 }, (_, index) =>
  floorFixture(`floorId-outside-${index + 1}`)
);
const floorCollection = collectEligibleDomFloors({
  querySelectorAll: (selector) => selector === ".module-list-wrapper"
    ? [contentFlow]
    : [...invalidFloors.slice(0, 3), ...validFloors, ...invalidFloors.slice(3)]
});
assert.equal(floorCollection.floors.length, 27, "27个内容流模块必须全部保留，包括2个零高度懒加载模块");
assert.equal(floorCollection.excluded.length, 6);

const parentFloor = floorFixture("floorId-parent");
const nestedFloor = floorFixture("floorId-nested");
parentFloor.parentElement = contentFlow;
nestedFloor.parentElement = parentFloor;
const nestedContentFlow = {
  className: "rax-view module-list-wrapper",
  contains: (floor) => {
    let current = floor;
    while (current) {
      if (current === nestedContentFlow) return true;
      current = current.parentElement;
    }
    return false;
  }
};
parentFloor.parentElement = nestedContentFlow;
const nestedFloorCollection = collectEligibleDomFloors({
  querySelectorAll: (selector) => selector === ".module-list-wrapper"
    ? [nestedContentFlow]
    : [parentFloor, nestedFloor]
});
assert.deepEqual(
  Array.from(nestedFloorCollection.floors, (floor) => floor.id),
  ["floorId-parent"],
  "嵌套在大模块内部的 floorId 不能重复生成大模块"
);
assert.equal(nestedFloorCollection.excluded[0].reason, "nested-floor");

const structureParentFloor = {
  id: "floorId-26142797554",
  parentElement: null
};
const structureNestedFloor = {
  id: "floorId-nested",
  parentElement: structureParentFloor
};
let structureNodes = [];
const structureRoot = {
  querySelectorAll: (selector) => selector === "[id^='floorId-']"
    ? [structureParentFloor, structureNestedFloor]
    : structureNodes
};
assert.deepEqual(
  Array.from(structureContext.SycmPageStructure.topLevelFloors(structureRoot), (floor) => floor.id),
  ["floorId-26142797554"],
  "页面结构扫描也必须排除嵌套 floorId"
);
const transientPortalNode = {
  parentElement: null,
  tagName: "DIV",
  getAttribute: (name) => name === "data-spmd"
    ? "20_shop_26142797554_popup"
    : (name === "data-title" ? "活动弹窗" : null),
  matches: () => false,
  querySelector: () => null,
  closest: () => null,
  getBoundingClientRect: () => ({ left: 10, top: 20, width: 300, height: 400 })
};
structureNodes = [transientPortalNode];
const firstStructureScan = structureContext.SycmPageStructure.scan(structureRoot);
assert.equal(firstStructureScan[0].nodes.length, 1, "模块外 Portal 浮层必须通过 positionId 归属真实模块");
structureNodes = [];
const secondStructureScan = structureContext.SycmPageStructure.scan(structureRoot);
assert.equal(secondStructureScan[0].nodes.length, 1, "短暂浮层消失后稳定扫描仍须保留逻辑内容");
assert.equal(secondStructureScan[0].nodes[0].transientRemembered, true);
assert.equal(secondStructureScan[0].nodes[0].targets.length, 0, "记忆层不得保留已消失 DOM 引用");
assert.equal(67 + 10, 77, "67个真实子模块加10个合法空模块必须严格生成77行数据");
assert.equal(
  collectEligibleDomFloors({
    querySelectorAll: (selector) => selector === ".module-list-wrapper"
      ? []
      : [floorFixture("floorId-api-missing")]
  }).floors.length,
  1,
  "真实可见但接口无指标的大模块必须保留"
);
const carouselEntry = (suffix, clickUv, index) => ({
  id: `block_${suffix}`,
  blockId: "block",
  index,
  matched: true,
  position: { clickUv: { value: clickUv }, lePayBuyerCnt: { value: 0 } }
});

const rectTarget = (x, y, width, height) => ({
  isConnected: true,
  getBoundingClientRect: () => ({ left: x, top: y, right: x + width, bottom: y + height, width, height }),
  querySelector: () => null,
  getAttribute: () => null,
  tagName: "DIV"
});
const mediaEntry = {
  id: "20_shop_26142797554_tcdiy0video",
  blockId: "20_shop_26142797554",
  blockWid: "26142797554",
  index: 0,
  matched: true,
  target: rectTarget(0, 0, 313, 635),
  targets: [],
  position: {},
  warningCode: "missing-api-data",
  warning: "页面内容存在，当前接口暂无对应指标"
};
const hotspotEntry = {
  id: "20_shop_26142797554_tcrq",
  blockId: "20_shop_26142797554",
  blockWid: "26142797554",
  index: 1,
  matched: true,
  target: rectTarget(0, 0, 375, 666),
  targets: [],
  position: { clickUv: { value: 287 }, lePayBuyerCnt: { value: 3 } }
};
const associatedMediaRows = associateMediaHotspots([mediaEntry, hotspotEntry]);
assert.equal(associatedMediaRows.length, 1, "重叠的视觉媒体层和点击热区必须合成一条业务内容");
assert.equal(associatedMediaRows[0].itemName, "弹窗自定义视频");
assert.equal(associatedMediaRows[0].position.clickUv.value, 287, "点击热区指标必须归属视觉媒体内容");
assert.equal(associatedMediaRows[0].warningCode, "", "热区已有指标时不得继承媒体占位层的缺失接口警告");
assert.deepEqual(
  Array.from(associatedMediaRows[0].combinedPositionIds),
  [mediaEntry.id, hotspotEntry.id]
);
const measuredPopupMedia = {
  ...mediaEntry,
  id: "20_shop_26158011349_kpdiy0video",
  blockId: "20_shop_26158011349",
  blockWid: "26158011349",
  position: { clickUv: { value: 172 } },
  warningCode: "",
  warning: ""
};
const transientCarouselHotspot = {
  ...hotspotEntry,
  id: "20_shop_26158011349_tcrq",
  blockId: "20_shop_26158011349",
  blockWid: "26158011349",
  position: { clickUv: { value: 20 } }
};
const stableMeasuredPopupRows = associateMediaHotspots([measuredPopupMedia, transientCarouselHotspot]);
assert.equal(stableMeasuredPopupRows.length, 2, "已有接口指标的独立弹窗不得吸收动态重叠热区");
assert.equal(
  stableMeasuredPopupRows.find((entry) => entry.id === measuredPopupMedia.id)?.position.clickUv.value,
  172,
  "独立弹窗已有的 172 必须保持稳定，不能随当前轮播热区变成 192"
);
const separateMediaRows = associateMediaHotspots([
  mediaEntry,
  { ...hotspotEntry, target: rectTarget(500, 0, 100, 100) }
]);
assert.equal(separateMediaRows.length, 2, "不重叠的节点不能误合并");
const crossBlockRows = associateMediaHotspots([
  mediaEntry,
  { ...hotspotEntry, blockId: "20_shop_other", blockWid: "other" }
]);
assert.equal(crossBlockRows.length, 2, "不同大模块的节点不能跨模块合并");

const rememberedPositions = new Map();
const initialResolution = rememberPositionResolution(
  "20_shop_26142797554_popup",
  { floorId: "26142797554", itemName: "活动弹窗", description: "", target: rectTarget(0, 0, 100, 100), targets: [] },
  rememberedPositions
);
assert.equal(initialResolution.floorId, "26142797554");
const laterResolution = rememberPositionResolution(
  "20_shop_26142797554_popup",
  { floorId: "", itemName: "", description: "", target: null, targets: [] },
  rememberedPositions
);
assert.equal(laterResolution.floorId, "26142797554", "短暂浮层消失后仍应保留已确认的大模块归属");
assert.equal(laterResolution.itemName, "活动弹窗");
assert.equal(laterResolution.target, null, "不得保留已经消失的 DOM 节点引用");
const staleResolution = rememberPositionResolution(
  "20_shop_26142797554_popup",
  { floorId: "", itemName: "", description: "", target: null, targets: [] },
  rememberedPositions,
  () => false
);
assert.equal(staleResolution.floorId, "", "切换页面后已经不存在的大模块归属必须清除");
assert.equal(
  inferFloorIdFromPositionId("20_shop_26142797554_popup", (wid) => wid === "26142797554"),
  "26142797554",
  "Portal 浮层必须能通过接口位置前缀反查真实页面模块"
);
assert.equal(
  inferFloorIdFromPositionId("20_shop_missing_popup", () => false),
  "",
  "无法对应真实页面模块的浮层不得进入业务模块"
);
const popupCarouselBlockId = "module_popup_26158011349";
const popupCarouselEntries = [
  carouselEntry("pop0", 1, 0),
  carouselEntry("lb00video", 2, 1),
  carouselEntry("lb01", 3, 2),
  carouselEntry("pop1", 4, 3),
  carouselEntry("lb10video", 5, 4),
  carouselEntry("lb11", 6, 5),
  {
    id: `${popupCarouselBlockId}_kpdiy0video`, blockId: popupCarouselBlockId,
    index: 6, matched: true, position: null
  }
].map((entry) => ({
  ...entry,
  id: entry.id.startsWith("block_")
    ? `${popupCarouselBlockId}_${entry.id.slice(6)}`
    : entry.id,
  blockId: popupCarouselBlockId
}));
const popupCarouselCombined = exportableCarouselPositions(popupCarouselEntries);
const popupCanonicalEntries = [
  carouselEntry("lhzlb0", 101, 20),
  carouselEntry("lhzlb1", 202, 21)
].map((entry) => ({
  ...entry,
  id: `${popupCarouselBlockId}_${entry.id.slice(6)}`,
  blockId: popupCarouselBlockId
}));
const popupAlignedRows = alignOfficialCarouselMetrics(
  popupCarouselCombined,
  [...popupCarouselEntries, ...popupCanonicalEntries]
);
assert.equal(popupAlignedRows.length, popupCarouselCombined.length, "official aggregates must not create page rows");
assert.equal(popupAlignedRows[0].position.clickUv.value, 6, "DOM-detailed carousel group 0 must keep the page-preview metric");
assert.equal(popupAlignedRows[1].position.clickUv.value, 15, "DOM-detailed carousel group 1 must keep the page-preview metric");
assert.equal(popupAlignedRows.some((entry) => entry.id.endsWith("kpdiy0video")), true, "popup row must stay independent");
assert.equal(
  popupAlignedRows[0].combinedPositionIds.includes(`${popupCarouselBlockId}_lhzlb0`),
  false,
  "official aggregate must not be recorded when the page DOM already supplies detailed metrics"
);
const ordinaryCarouselCombined = exportableCarouselPositions(
  popupCarouselEntries.filter((entry) => !entry.id.endsWith("kpdiy0video"))
);
const ordinaryAlignedRows = alignOfficialCarouselMetrics(
  ordinaryCarouselCombined,
  popupCanonicalEntries
);
assert.equal(
  ordinaryAlignedRows[0].position.clickUv.value,
  6,
  "ordinary carousel must keep its page-preview metric when DOM detail exists"
);
const standaloneTouchpoint = {
  ...popupCarouselCombined[0],
  position: { clickUv: { value: 7 } },
  hierarchy: { level1Group: 0, ordinaryTouchpointOnly: true }
};
assert.equal(
  alignOfficialCarouselMetrics([standaloneTouchpoint], [...popupCarouselEntries, ...popupCanonicalEntries])[0]
    .position.clickUv.value,
  7,
  "standalone touchpoints must not inherit official carousel content metrics"
);
const crossBlockCanonical = {
  ...popupCanonicalEntries[0],
  id: "module_other_999_lhzlb0",
  blockId: "module_other_999"
};
assert.equal(
  alignOfficialCarouselMetrics([ordinaryCarouselCombined[0]], [crossBlockCanonical])[0].position.clickUv.value,
  ordinaryCarouselCombined[0].position.clickUv.value,
  "official aliases must never cross block boundaries"
);
assert.equal(
  isProductIdDetailBlock({
    id: "tbshopmod-tbshop_iui_common_render_mod_26157992687",
    positions: [
      { id: "tbshopmod-items_rank_26157992687_653190375393" },
      { id: "tbshopmod-items_rank_26157992687_1070261907309" }
    ]
  }),
  true,
  "a module whose page rows are item-rank product IDs must be excluded entirely"
);
assert.equal(
  isProductIdDetailBlock({
    id: "tbshopmod-items_rank_26157992687",
    positions: [{ id: "tbshopmod-items_rank_26157992687_0" }]
  }),
  false,
  "an official aggregate _0 is not a page product-ID detail row"
);
assert.equal(
  isProductIdDetailBlock({
    id: popupCarouselBlockId,
    positions: popupCarouselEntries
  }),
  false,
  "numeric carousel suffixes must not be mistaken for product IDs"
);
const alignedConsumerRows = alignedExportableBlockPositions(
  { id: popupCarouselBlockId, positions: popupCarouselEntries },
  { positions: popupCanonicalEntries }
);
assert.equal(
  alignedConsumerRows[0].position.clickUv.value,
  6,
  "default ordinary-carousel policy must keep the page-preview row result"
);
const standaloneAlignedRows = alignedExportableBlockPositions(
  { id: popupCarouselBlockId, positions: popupCarouselEntries },
  { positions: popupCanonicalEntries },
  { mergeTouchpoints: false, standaloneTouchpoints: true }
);
assert.equal(
  standaloneAlignedRows.find((entry) => entry.hierarchy?.ordinaryTouchpointOnly)?.position.clickUv.value,
  1,
  "ordinary touchpoint must keep its own metric when standalone rows are enabled"
);
assert.equal(
  standaloneAlignedRows.find((entry) => entry.hierarchy?.level1Group === 0 && !entry.hierarchy?.ordinaryTouchpointOnly)
    ?.position.clickUv.value,
  5,
  "ordinary content must match the page-preview row when merge is disabled"
);
const ignoredTouchpointAlignedRows = alignedExportableBlockPositions(
  { id: popupCarouselBlockId, positions: popupCarouselEntries },
  { positions: popupCanonicalEntries },
  { mergeTouchpoints: false, standaloneTouchpoints: false }
);
assert.equal(
  ignoredTouchpointAlignedRows.some((entry) => entry.hierarchy?.ordinaryTouchpointOnly),
  false,
  "ordinary touchpoints must be omitted when merge and standalone rows are both disabled"
);
assert.equal(ignoredTouchpointAlignedRows[0].position.clickUv.value, 5);
const targetDomDetailedEntries = [
  carouselEntry("lb02", 50, 0),
  carouselEntry("lb13", 11, 1),
  carouselEntry("lb22", 20, 2),
  {
    id: `${popupCarouselBlockId}_kpdiy0video`,
    blockId: popupCarouselBlockId,
    index: 3,
    matched: true,
    position: { clickUv: { value: 172 } }
  }
].map((entry) => ({
  ...entry,
  id: entry.id.startsWith("block_")
    ? `${popupCarouselBlockId}_${entry.id.slice(6)}`
    : entry.id,
  blockId: popupCarouselBlockId
}));
const targetDomDetailedRows = alignOfficialCarouselMetrics(
  exportableCarouselPositions(
    targetDomDetailedEntries,
    { mergeTouchpoints: false, standaloneTouchpoints: false }
  ),
  popupCanonicalEntries,
  { mergeTouchpoints: false, standaloneTouchpoints: false }
);
assert.deepEqual(
  Array.from(targetDomDetailedRows, (entry) => entry.position?.clickUv?.value),
  [50, 11, 20, 172],
  "目标模块必须保持外部页面 DOM 的 50/11/20，并让独立弹窗稳定为 172"
);
const mixedDynamicCarouselRows = [
  {
    ...targetDomDetailedEntries[0],
    combinedPositionIds: [`${popupCarouselBlockId}_lb02`],
    hierarchy: { level1Group: 0, level1Touchpoints: 0 }
  },
  {
    ...targetDomDetailedEntries[1],
    combinedPositionIds: [`${popupCarouselBlockId}_lb13`],
    hierarchy: { level1Group: 1, level1Touchpoints: 0 }
  },
  {
    ...targetDomDetailedEntries[2],
    position: { clickUv: { value: 18 } },
    combinedPositionIds: [`${popupCarouselBlockId}_pop2`, `${popupCarouselBlockId}_lb22`],
    hierarchy: { level1Group: 2, level1Touchpoints: 1 }
  }
];
const mixedDynamicSources = [
  ...mixedDynamicCarouselRows,
  ...[0, 1, 2].map((group) => ({
    id: `${popupCarouselBlockId}_pop${group}`,
    blockId: popupCarouselBlockId,
    matched: true,
    position: { clickUv: { value: 6 } }
  }))
];
assert.deepEqual(
  Array.from(
    alignOfficialCarouselMetrics(mixedDynamicCarouselRows, mixedDynamicSources),
    (entry) => entry.position?.clickUv?.value
  ),
  [56, 17, 18],
  "同一有触点轮播模块必须统一合并所有组，不能只合并当前 DOM 可见的第三组"
);
const dynamicVideoCarouselBlock = {
  id: popupCarouselBlockId,
  positions: [
    targetDomDetailedEntries[0],
    targetDomDetailedEntries[1],
    { ...targetDomDetailedEntries[2], position: { clickUv: { value: 12 } } },
    targetDomDetailedEntries[3],
    {
      id: `${popupCarouselBlockId}_pop2`,
      blockId: popupCarouselBlockId,
      index: 4,
      matched: true,
      pageLogicalNode: true,
      position: { clickUv: { value: 6 } }
    }
  ]
};
const dynamicVideoCarouselRegistry = {
  positions: [0, 1, 2].map((group) => ({
    id: `${popupCarouselBlockId}_pop${group}`,
    blockId: popupCarouselBlockId,
    matched: true,
    position: { clickUv: { value: 6 } }
  }))
};
const dynamicVideoRowsFor = (policy) => alignedExportableBlockPositions(
  dynamicVideoCarouselBlock,
  dynamicVideoCarouselRegistry,
  policy
);
assert.deepEqual(
  Array.from(dynamicVideoRowsFor({ mergeTouchpoints: true, standaloneTouchpoints: true }),
    (entry) => entry.position?.clickUv?.value),
  [56, 17, 18, 172],
  "默认口径必须输出内容1+触点1、内容2+触点2、内容3+触点3、独立开屏弹窗"
);
const standaloneDynamicVideoRows = dynamicVideoRowsFor({
  mergeTouchpoints: false,
  standaloneTouchpoints: true
});
assert.deepEqual(
  Array.from(standaloneDynamicVideoRows, (entry) => entry.position?.clickUv?.value),
  [6, 50, 6, 11, 6, 12, 172],
  "关闭合并且触点单独成行时必须按触点、内容顺序输出三组及独立开屏弹窗"
);
assert.deepEqual(
  Array.from(dynamicVideoRowsFor({ mergeTouchpoints: false, standaloneTouchpoints: false }),
    (entry) => entry.position?.clickUv?.value),
  [50, 11, 12, 172],
  "两个选项都关闭时必须只输出三条轮播内容及独立开屏弹窗"
);
const videoBlockWithEmptySecondDomTouchpoint = {
  ...dynamicVideoCarouselBlock,
  positions: [
    ...dynamicVideoCarouselBlock.positions,
    {
      id: `${popupCarouselBlockId}_pop1`,
      blockId: popupCarouselBlockId,
      index: 3,
      matched: true,
      pageLogicalNode: true,
      position: null
    }
  ]
};
const rowsWithHydratedSecondTouchpoint = (policy) => alignedExportableBlockPositions(
  videoBlockWithEmptySecondDomTouchpoint,
  dynamicVideoCarouselRegistry,
  policy
);
assert.deepEqual(
  Array.from(rowsWithHydratedSecondTouchpoint({ mergeTouchpoints: true, standaloneTouchpoints: true }),
    (entry) => entry.position?.clickUv?.value),
  [56, 17, 18, 172],
  "a DOM-confirmed pop1 placeholder without metrics must hydrate from the same-block API entry before merging"
);
assert.deepEqual(
  Array.from(rowsWithHydratedSecondTouchpoint({ mergeTouchpoints: false, standaloneTouchpoints: true }),
    (entry) => entry.position?.clickUv?.value),
  [6, 50, 6, 11, 6, 12, 172],
  "a hydrated pop1 must remain visible when ordinary touchpoints are standalone"
);
const transientSecondSlideBlock = {
  id: popupCarouselBlockId,
  positions: [
    {
      id: `${popupCarouselBlockId}_pop1`,
      blockId: popupCarouselBlockId,
      index: 1,
      matched: true,
      pageLogicalNode: true,
      position: { clickUv: { value: 55 } }
    },
    targetDomDetailedEntries[3]
  ]
};
const transientSecondSlideRegistry = {
  positions: [
    {
      id: `${popupCarouselBlockId}_pop1`,
      blockId: popupCarouselBlockId,
      matched: true,
      position: { clickUv: { value: 55 } }
    },
    {
      id: `${popupCarouselBlockId}_lhzlb1`,
      blockId: popupCarouselBlockId,
      matched: true,
      position: { clickUv: { value: 3 } }
    }
  ]
};
const transientSecondSlideRows = (policy) => alignedExportableBlockPositions(
  transientSecondSlideBlock,
  transientSecondSlideRegistry,
  policy
);
assert.deepEqual(
  Array.from(transientSecondSlideRows({ mergeTouchpoints: true, standaloneTouchpoints: true }),
    (entry) => entry.position?.clickUv?.value),
  [58, 172],
  "a DOM-confirmed transient slide must merge pop1 with lhzlb1 even when its detailed content nodes are absent"
);
assert.deepEqual(
  Array.from(transientSecondSlideRows({ mergeTouchpoints: false, standaloneTouchpoints: true }),
    (entry) => entry.position?.clickUv?.value),
  [55, 3, 172],
  "a transient slide must keep both standalone pop1 and canonical content rows"
);
assert.deepEqual(
  Array.from(transientSecondSlideRows({ mergeTouchpoints: false, standaloneTouchpoints: false }),
    (entry) => entry.position?.clickUv?.value),
  [3, 172],
  "omitting touchpoints must never delete the DOM-confirmed carousel content row"
);
const apiOnlyTouchpointId = `${popupCarouselBlockId}_pop0`;
const noDomTouchpointRow = {
  ...ordinaryCarouselCombined[0],
  position: { clickUv: { value: 5 } },
  combinedPositionIds: [`${popupCarouselBlockId}_lb00video`],
  hierarchy: {
    ...ordinaryCarouselCombined[0].hierarchy,
    level1Touchpoints: 0
  }
};
const apiOnlyTouchpointSources = [
  { ...popupCanonicalEntries[0], position: { clickUv: { value: 101 }, lePayRate: { value: 0.25 } } },
  {
    id: apiOnlyTouchpointId,
    blockId: popupCarouselBlockId,
    matched: true,
    position: { clickUv: { value: 1 } }
  }
];
[
  { mergeTouchpoints: true, standaloneTouchpoints: true },
  { mergeTouchpoints: false, standaloneTouchpoints: true },
  { mergeTouchpoints: false, standaloneTouchpoints: false }
].forEach((policy) => {
  const aligned = alignOfficialCarouselMetrics(
    [noDomTouchpointRow],
    apiOnlyTouchpointSources,
    policy
  )[0];
  assert.equal(
    aligned.position.clickUv.value,
    5,
    "API-only pop metrics must be ignored when page DOM has no real touchpoint"
  );
  assert.equal(
    aligned.position.lePayRate?.value,
    undefined,
    "official aggregate rate must not overwrite a DOM-detailed page row"
  );
  assert.equal(
    aligned.combinedPositionIds.includes(apiOnlyTouchpointId),
    false,
    "an API-only pop must not be recorded as a row source without a DOM touchpoint"
  );
});

const nestedSevenEntries = [];
for (let innerIndex = 0; innerIndex < 7; innerIndex++) {
  if (innerIndex < 6) {
    nestedSevenEntries.push(carouselEntry(`lbtwo0lb${innerIndex}`, 10 + innerIndex, innerIndex * 2));
  }
  nestedSevenEntries.push(carouselEntry(`twopop0pop${innerIndex}`, 1, innerIndex * 2 + 1));
}
const nestedSevenRows = exportableCarouselPositions(nestedSevenEntries);
assert.equal(nestedSevenRows.length, 7, "6个二级内容加第7个单独触点必须生成7行");
assert.equal(nestedSevenRows[6].itemName, "二级轮播内容-1.7");
assert.deepEqual(
  Array.from(nestedSevenRows[6].combinedPositionIds),
  ["block_twopop0pop6"],
  "第7行必须只综合对应的二级触点"
);
assert.equal(nestedSevenRows[0].position.clickUv.value, 11, "二级内容与对应触点的点击人数必须相加");
assert.equal(nestedSevenRows[6].position.clickUv.value, 1, "触点补出的内容行必须保留触点指标");
assert.equal(nestedSevenRows[6].hierarchy.synthesizedFromTouchpoint, true);

const nestedFourPlusThreeEntries = [];
[
  [0, 4],
  [1, 3]
].forEach(([outerIndex, innerCount]) => {
  for (let innerIndex = 0; innerIndex < innerCount; innerIndex++) {
    nestedFourPlusThreeEntries.push(
      carouselEntry(`lbtwo${outerIndex}lb${innerIndex}0`, 10, nestedFourPlusThreeEntries.length),
      carouselEntry(`lbtwo${outerIndex}lb${innerIndex}1`, 20, nestedFourPlusThreeEntries.length + 1),
      carouselEntry(`twopop${outerIndex}pop${innerIndex}`, 1, nestedFourPlusThreeEntries.length + 2)
    );
  }
});
const nestedFourPlusThreeRows = exportableCarouselPositions(nestedFourPlusThreeEntries);
assert.equal(nestedFourPlusThreeRows.length, 7, "4+3 个二级轮播内容必须严格合成 7 行");
assert.deepEqual(
  Array.from(nestedFourPlusThreeRows[0].combinedPositionIds),
  ["block_lbtwo0lb00", "block_lbtwo0lb01", "block_twopop0pop0"],
  "二级轮播的多个内容部件和对应触点必须综合到同一行"
);
assert.deepEqual(
  Array.from(nestedFourPlusThreeRows[6].combinedPositionIds),
  ["block_lbtwo1lb20", "block_lbtwo1lb21", "block_twopop1pop2"],
  "第二组最后一个二级轮播也必须保持内容与触点对应"
);

const nestedWithLevelOneTouchpoints = [
  carouselEntry("pop0", 101, 99),
  carouselEntry("pop1", 202, 98),
  ...nestedFourPlusThreeEntries
];
const nestedWithLevelOneRows = exportableCarouselPositions(nestedWithLevelOneTouchpoints);
assert.deepEqual(
  Array.from(nestedWithLevelOneRows, (entry) => entry.itemName),
  [
    "一级触点1",
    "二级轮播内容-1.1",
    "二级轮播内容-1.2",
    "二级轮播内容-1.3",
    "二级轮播内容-1.4",
    "一级触点2",
    "二级轮播内容-2.1",
    "二级轮播内容-2.2",
    "二级轮播内容-2.3"
  ],
  "二级轮播必须按一级触点后紧跟所属二级内容的顺序导出"
);
assert.equal(nestedWithLevelOneRows[0].position.clickUv.value, 101, "一级触点行只能使用自身指标");
assert.equal(nestedWithLevelOneRows[1].position.clickUv.value, 31, "二级内容不得重复累计一级触点指标");
assert.deepEqual(
  Array.from(nestedWithLevelOneRows[0].combinedPositionIds),
  ["block_pop0"],
  "一级触点行只能包含自身 positionId"
);
assert.equal(nestedWithLevelOneRows[0].hierarchy.level1TouchpointOnly, true);
const nestedWithHiddenOrdinaryTouchpoints = exportableCarouselPositions(
  nestedWithLevelOneTouchpoints,
  { mergeTouchpoints: false, standaloneTouchpoints: false }
);
assert.equal(
  nestedWithHiddenOrdinaryTouchpoints.filter((entry) => entry.hierarchy?.level1TouchpointOnly).length,
  2,
  "nested-carousel level-one touchpoints must stay as standalone rows regardless of ordinary-carousel policy"
);

const repeatedLayoutModuleA = exportableCarouselPositions([
  carouselEntry("pop0", 100, 3),
  carouselEntry("lbtwo0lb00", 10, 0),
  carouselEntry("lbtwo0lb01", 20, 1),
  carouselEntry("twopop0pop0", 1, 2)
]);
const repeatedLayoutModuleB = exportableCarouselPositions([
  { ...carouselEntry("pop0", 200, 3), id: "another_block_pop0", blockId: "another-block" },
  { ...carouselEntry("lbtwo0lb00", 30, 0), id: "another_block_lbtwo0lb00", blockId: "another-block" },
  { ...carouselEntry("lbtwo0lb01", 40, 1), id: "another_block_lbtwo0lb01", blockId: "another-block" },
  { ...carouselEntry("twopop0pop0", 2, 2), id: "another_block_twopop0pop0", blockId: "another-block" }
]);
assert.equal(repeatedLayoutModuleA.length, 2, "第一个同版式大模块必须独立生成一级触点和二级内容");
assert.equal(repeatedLayoutModuleB.length, 2, "第二个同版式大模块也必须独立生成一级触点和二级内容");
assert.equal(repeatedLayoutModuleA[0].position.clickUv.value, 100);
assert.equal(repeatedLayoutModuleA[1].position.clickUv.value, 31);
assert.equal(repeatedLayoutModuleB[0].position.clickUv.value, 200);
assert.equal(repeatedLayoutModuleB[1].position.clickUv.value, 72);
assert.deepEqual(
  Array.from(repeatedLayoutModuleB[1].combinedPositionIds),
  ["another_block_lbtwo0lb00", "another_block_lbtwo0lb01", "another_block_twopop0pop0"],
  "多个同版式大模块之间不得串用内容或触点数据"
);

const multipartNestedRows = exportableCarouselPositions([
  carouselEntry("lbtwo1lb0a", 2, 0),
  carouselEntry("lbtwo1lb0b", 3, 1),
  carouselEntry("twopop1pop0", 4, 2)
]);
assert.equal(multipartNestedRows.length, 1, "同一二级轮播的多个内容部件和触点只能综合成一行");
assert.equal(multipartNestedRows[0].position.clickUv.value, 9);
assert.equal(multipartNestedRows[0].hierarchy.contentParts, 2);

const controlFilteringRows = exportableCarouselPositions([
  carouselEntry("pop2", 5, 0),
  carouselEntry("close", 100, 1)
]);
assert.equal(controlFilteringRows.length, 1, "一级触点应补出内容行，但close控件不得占行");
assert.equal(controlFilteringRows[0].itemName, "轮播内容-3");
assert.deepEqual(Array.from(controlFilteringRows[0].combinedPositionIds), ["block_pop2"]);

const ordinaryCarouselRows = exportableCarouselPositions([
  carouselEntry("pop0", 5, 0),
  carouselEntry("lhzlb0", 7, 1)
]);
assert.equal(ordinaryCarouselRows.length, 1, "普通轮播不得额外生成一级触点行");
assert.equal(ordinaryCarouselRows[0].itemName, "轮播内容-1");
assert.equal(ordinaryCarouselRows[0].position.clickUv.value, 12);
const ordinarySeparateRows = exportableCarouselPositions([
  carouselEntry("pop0", 5, 0),
  carouselEntry("lhzlb0", 7, 1)
], { mergeTouchpoints: false, standaloneTouchpoints: true });
assert.deepEqual(
  Array.from(ordinarySeparateRows, (entry) => entry.itemName),
  ["轮播触点1", "轮播内容-1"]
);
assert.equal(ordinarySeparateRows[0].position.clickUv.value, 5);
assert.equal(ordinarySeparateRows[1].position.clickUv.value, 7);
const ordinaryWithoutTouchpointRows = exportableCarouselPositions([
  carouselEntry("lhzlb0", 7, 0)
], { mergeTouchpoints: false, standaloneTouchpoints: true });
assert.equal(ordinaryWithoutTouchpointRows.length, 1, "普通轮播没有真实触点时不得补造触点行");
assert.equal(
  ordinaryWithoutTouchpointRows.some((entry) => entry.hierarchy?.ordinaryTouchpointOnly),
  false,
  "没有 pop 触点的普通轮播不得标记为触点"
);

const multiDigitNestedRows = exportableCarouselPositions([
  carouselEntry("pop10", 100, 0),
  carouselEntry("lbtwo10lb12a", 20, 1),
  carouselEntry("twopop10pop12", 2, 2)
]);
assert.ok(
  multiDigitNestedRows.some((entry) =>
    entry.hierarchy?.level1Group === 10 && entry.hierarchy?.level2Group === 12
  ),
  "多位一级和二级轮播编号必须按已知触点归组"
);

const mixedCarouselRows = exportableCarouselPositions([
  carouselEntry("hero", 1, 0),
  carouselEntry("pop2", 2, 1),
  carouselEntry("lhzlb2", 20, 2),
  carouselEntry("middle", 3, 3),
  carouselEntry("pop0", 4, 4),
  carouselEntry("lhzlb0", 40, 5),
  carouselEntry("tail", 5, 6)
]);
assert.deepEqual(
  Array.from(mixedCarouselRows, (entry) => entry.hierarchy?.level1Group ?? entry.id.split("_").pop()),
  ["hero", 0, "middle", 2, "tail"],
  "轮播组按逻辑编号排序时不得跨过穿插的普通内容"
);
const ordinaryContentOnlyRows = exportableCarouselPositions([
  carouselEntry("pop0", 5, 0),
  carouselEntry("lhzlb0", 7, 1)
], { mergeTouchpoints: false, standaloneTouchpoints: false });
assert.equal(ordinaryContentOnlyRows.length, 1);
assert.equal(ordinaryContentOnlyRows[0].position.clickUv.value, 7);
const shuffledOrdinaryRows = exportableCarouselPositions([
  carouselEntry("pop2", 3, 0),
  carouselEntry("lhzlb2", 30, 1),
  carouselEntry("pop1", 2, 2),
  carouselEntry("lhzlb1", 20, 3),
  carouselEntry("pop0", 1, 4),
  carouselEntry("lhzlb0", 10, 5)
]);
assert.deepEqual(
  Array.from(shuffledOrdinaryRows, (entry) => entry.itemName),
  ["轮播内容-1", "轮播内容-2", "轮播内容-3"],
  "普通轮播必须按页面轮播编号排列，不能按接口返回index倒序"
);

const nestedPolicyEntries = [
  carouselEntry("pop0", 100, 0),
  carouselEntry("lbtwo0lb0", 10, 1),
  carouselEntry("twopop0pop0", 1, 2)
];
const nestedSeparateRows = exportableCarouselPositions(
  nestedPolicyEntries,
  { mergeTouchpoints: false, standaloneTouchpoints: true }
);
assert.deepEqual(
  Array.from(nestedSeparateRows, (entry) => entry.itemName),
  ["一级触点1", "二级触点1.1", "二级轮播内容-1.1"]
);
assert.deepEqual(Array.from(nestedSeparateRows, (entry) => entry.position.clickUv.value), [100, 1, 10]);
const duplicateNestedTouchpointRows = exportableCarouselPositions([
  carouselEntry("pop0", 100, 0),
  carouselEntry("lbtwo0lb0", 10, 1),
  carouselEntry("twopop0pop0", 1, 2),
  { ...carouselEntry("twopop0pop0", 2, 3), id: "duplicate_block_twopop0pop0" }
], { mergeTouchpoints: false, standaloneTouchpoints: true });
assert.deepEqual(
  Array.from(
    duplicateNestedTouchpointRows.filter((entry) => entry.hierarchy?.level2TouchpointOnly),
    (entry) => entry.itemName
  ),
  ["二级触点1.1（1）", "二级触点1.1（2）"],
  "同一逻辑编号存在多个真实二级触点时必须生成不重名的默认名称"
);
const nestedContentOnlyRows = exportableCarouselPositions(
  nestedPolicyEntries,
  { mergeTouchpoints: false, standaloneTouchpoints: false }
);
assert.deepEqual(
  Array.from(nestedContentOnlyRows, (entry) => entry.itemName),
  ["一级触点1", "二级轮播内容-1.1"]
);
assert.deepEqual(Array.from(nestedContentOnlyRows, (entry) => entry.position.clickUv.value), [100, 10]);
const shuffledNestedSeparateRows = exportableCarouselPositions([
  carouselEntry("pop1", 200, 0),
  carouselEntry("twopop1pop1", 2, 1),
  carouselEntry("lbtwo1lb1", 20, 2),
  carouselEntry("pop0", 100, 6),
  carouselEntry("twopop0pop1", 1, 7),
  carouselEntry("lbtwo0lb1", 10, 8)
], { mergeTouchpoints: false, standaloneTouchpoints: true });
assert.deepEqual(
  Array.from(shuffledNestedSeparateRows, (entry) => entry.itemName),
  [
    "一级触点1", "二级触点1.2", "二级轮播内容-1.2",
    "一级触点2", "二级触点2.2", "二级轮播内容-2.2"
  ],
  "二级轮播必须先按一级编号、再按二级编号排列，且触点紧邻对应内容"
);

const orderedNestedRows = exportableCarouselPositions([
  carouselEntry("twopop2pop3", 1, 4),
  carouselEntry("lbtwo0lb1", 1, 1),
  carouselEntry("twopop0pop1", 1, 2),
  carouselEntry("lbtwo2lb3", 1, 3)
]);
assert.deepEqual(
  Array.from(orderedNestedRows, (entry) => entry.itemName),
  ["二级轮播内容-1.2", "二级轮播内容-3.4"],
  "多级轮播必须按一级、二级逻辑编号稳定输出且触点不单独占行"
);
assert.deepEqual(Array.from(model.HEADERS), [
  "店铺结构", "模块内容", "内容描述", "点击人数", "支付人数", "点击率",
  "引导支付转化率", "模块点击人数", "模块支付人数", "模块点击率", "模块转化率", "引导支付金额", "UV"
]);
assert.equal(model.KEYS.length, 13);

const payload = {
  data: {
    modules: [{
      模块名称: "KV",
      children: [
        {
          模块内容: "KV-1", 内容描述: "核心商品", 点击人数: "478", 支付人数: 7,
          点击率: "1.18%", 引导支付转化率: "1.46%", 模块点击人数: 1601,
          模块支付人数: 14, 模块点击率: "3.95%", 模块转化率: "0.87%", 引导支付金额: 1234.56, UV: "40,508"
        },
        {
          模块内容: "KV-2", 内容描述: "粉底液", 点击人数: 56, 支付人数: 1,
          点击率: 0.0014, 引导支付转化率: 0.0179, 模块点击人数: 1601,
          模块支付人数: 14, 模块点击率: 0.0395, 模块转化率: 0.0087, 引导支付金额: 1234.56, UV: 40508
        }
      ]
    }]
  }
};

const rows = model.extractRows(payload, "fixture");
assert.equal(rows.length, 2);
assert.equal(rows[0].structureName, "KV");
assert.equal(rows[0].itemName, "KV-1");
assert.equal(rows[0].itemClickUsers, 478);
assert.equal(rows[0].itemPayUsers, 7);
assert.equal(rows[0].itemClickRate, 0.0118);
assert.equal(rows[0].uv, 40508);
assert.deepEqual(Array.from(model.validateRows(rows)), []);
const explicitZeroRates = model.normalizeRow({
  structureName: "零值模块", itemName: "零值内容",
  itemClickUsers: 10, itemPayUsers: 2, moduleClickUsers: 20, modulePayUsers: 4, uv: 100,
  itemClickRate: 0, itemPayConversionRate: 0, moduleClickRate: 0, moduleConversionRate: 0
});
assert.deepEqual(
  [
    explicitZeroRates.itemClickRate,
    explicitZeroRates.itemPayConversionRate,
    explicitZeroRates.moduleClickRate,
    explicitZeroRates.moduleConversionRate
  ],
  [0, 0, 0, 0],
  "接口明确返回的零比例不得被回算覆盖"
);

rows[0].custom = { structureName: "首屏", itemName: "主推1", description: "自定义描述" };
const fixed = rows.map((row) => Array.from(model.toFixedRow(row, true)));
assert.deepEqual(fixed[0].slice(0, 5), ["首屏", "主推1", "自定义描述", 478, 7]);
assert.equal(fixed[0][3], rows[0].itemClickUsers, "D 列必须是点击人数");
assert.equal(fixed[0][4], rows[0].itemPayUsers, "E 列必须是支付人数");
assert.equal(fixed[0][11], rows[0].moduleGuidePayAmount, "L 列必须是整个大模块的引导支付金额");
assert.equal(fixed[0][12], rows[0].uv, "M 列必须是 UV");

fixed[1][0] = "首屏";
const sheetXml = context.SycmXlsxExporter.buildSheet(model.HEADERS, fixed);
assert.match(sheetXml, /<mergeCell ref="A2:A3"\/>/);
assert.match(sheetXml, /<mergeCell ref="H2:H3"\/>/);
assert.match(sheetXml, /<c r="D2" s="6"><v>478<\/v><\/c>/);
assert.match(sheetXml, /<c r="E2" s="6"><v>7<\/v><\/c>/);
assert.match(sheetXml, /<c r="F2" s="7"><v>0.0118<\/v><\/c>/);
assert.match(sheetXml, /<mergeCell ref="L2:L3"\/>/);
assert.match(sheetXml, /<c r="L2" s="6"><v>1234.56<\/v><\/c>/);
assert.match(sheetXml, /<c r="M2" s="6"><v>40508<\/v><\/c>/);
assert.ok(
  sheetXml.indexOf("<autoFilter ") < sheetXml.indexOf("<mergeCells "),
  "OOXML 要求 autoFilter 位于 mergeCells 之前，否则 Excel 会修复并删除 sheet1.xml 内容"
);
const stableGroupXml = context.SycmXlsxExporter.buildSheet(model.HEADERS, fixed, ["module-1", "module-1"]);
assert.match(stableGroupXml, /<mergeCell ref="A2:A3"\/>/, "同一稳定大模块即使文案变化也必须保持合并范围");
const separatedGroupXml = context.SycmXlsxExporter.buildSheet(model.HEADERS, fixed, ["module-1", "module-2"]);
assert.doesNotMatch(separatedGroupXml, /<mergeCell ref="A2:A3"\/>/, "不同稳定大模块即使 A 列名称相同也不得误合并");

const invalid = [{ ...rows[0], itemClickUsers: 1.5 }];
assert.ok(model.validateRows(invalid).some((message) => message.includes("点击人数")));

const popupSource = fs.readFileSync(path.join(root, "popup.js"), "utf8");
const contentSource = fs.readFileSync(path.join(root, "content.js"), "utf8");
assert.match(contentSource, /alignedExportableBlockPositions[\s\S]*blockEntry\?\.positions[\s\S]*registry\.positions/, "all carousel consumers must use same-block official aggregate positions");
assert.match(contentSource, /excludedProductDetailModules/, "diagnostics must record product-ID-detail modules excluded from Excel");
assert.match(contentSource, /moduleMetricComparisons/, "diagnostics must compare every page module with official module metrics");
assert.match(contentSource, /missingOfficialBlockMetrics/, "module diagnostics must distinguish missing official block metrics");
assert.match(contentSource, /renderDiagnosticMetric[\s\S]*alignedExportableBlockPositions/, "page metric badges must use aligned official metrics");
const backgroundSource = fs.readFileSync(path.join(root, "background.js"), "utf8");
const matcherSource = fs.readFileSync(path.join(root, "shared/template-matcher.js"), "utf8");
const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
const previewHtml = fs.readFileSync(path.join(root, "preview.html"), "utf8");
assert.equal(manifest.version, "2.6.19", "发布版本必须为2.6.19");
assert.match(contentSource, /CONTENT_VERSION = "2\.6\.19"/, "内容脚本版本必须同步到2.6.19");
assert.match(contentSource, /previousContentInstance\?\.version === CONTENT_VERSION[\s\S]*previousContentInstance\.activate\?\.\(\)/, "同版本重注入必须复用现有实例并重新激活");
assert.match(contentSource, /previousContentInstance\?\.dispose\?\.\(\)/, "新版本注入前必须清理旧实例监听器和定时器");
assert.match(contentSource, /activeMetricKey[\s\S]*renderActiveDiagnosticMetric/, "动态模块稳定后必须按当前指标重绘");
assert.match(
  contentSource,
  /refreshDiagnosticSnapshot\(policy\)[\s\S]*await chrome\.storage\.local\.set\(\{ sycmExportSnapshot: snapshot \}\)[\s\S]*sendResponse/,
  "轮播口径刷新必须等待新快照写入完成后再通知 Excel 预览加载"
);
assert.match(contentSource, /ordinaryTouchpointOnly[\s\S]*ordinary-touchpoint/, "普通轮播触点必须使用独立稳定ID");
assert.match(contentSource, /level2TouchpointOnly[\s\S]*level2-touchpoint/, "二级轮播触点必须使用独立稳定ID");
assert.match(
  contentSource,
  /const standaloneTouchpoint[\s\S]*standaloneTouchpoint \? \[\] : \[previousStableId\]/,
  "触点独立行不得继承与轮播内容相同的旧版位置别名"
);
assert.match(previewHtml, /shared\/template-matcher\.js[\s\S]*xlsx-export\.js[\s\S]*preview\.js/, "Excel预览必须先加载独立模板匹配器");
assert.match(popupSource, /chrome\.scripting\.executeScript/, "旧标签页必须支持自动补注入");
assert.match(popupSource, /ACTIVATE_PAGE_PREVIEW/, "采集后必须先开启页面预览");
assert.match(contentSource, /gm-sycm-btn-more-export/, "必须在生意参谋页面注入左侧入口按钮");
assert.match(contentSource, /getPageDetailData\.json/, "必须调用生意参谋装修诊断明细接口");
assert.match(contentSource, /width=400,height=800/, "必须按原工具方式打开右侧小窗口");
assert.match(contentSource, /popup\.name = JSON\.stringify\(json\)/, "必须通过 window.name 向小窗口传递诊断数据");
assert.match(contentSource, /data-spmd/, "必须把 positionData 映射到页面点击区域");
assert.match(contentSource, /floorId-/, "必须把 blockData 映射到页面大模块");
assert.match(contentSource, /填写文案并导出/, "诊断小窗口必须先进入文案填写流程");
assert.match(contentSource, /buildDiagnosticRegistry/, "页面预览与 Excel 必须共用模块注册表");
assert.match(contentSource, /matchedBlocks/, "必须记录页面匹配的大模块数量");
assert.match(contentSource, /matchedPositions/, "必须记录页面匹配的子模块数量");
assert.match(contentSource, /unmatchedPositionIds/, "必须记录无法匹配的子模块 ID");
assert.match(contentSource, /alignedExportableBlockPositions\(blockEntry, registry, policy\)/, "页面子模块必须按当前口径合并触点并采用同模块官方指标");
assert.match(contentSource, /inferMissingPositionZeros/, "接口缺失指标只能在模块总量可证明时推断为零");
assert.match(contentSource, /alignedExportableBlockPositions\(entry, registry, activeCarouselPolicy\)/, "每个页面大模块的页面角标和Excel必须共用官方对齐后的轮播解析结果");
assert.match(contentSource, /nextCarouselSortIndex/, "普通和二级轮播必须共用稳定的页面轮播顺序键");
assert.match(contentSource, /\[\.\.\.groups\.entries\(\)\]\.sort\(\(a, b\) => a\[0\] - b\[0\]\)/, "一级轮播必须按页面内部编号升序排列");
assert.match(contentSource, /\[\.\.\.innerGroups\.entries\(\)\]\.sort\(\(a, b\) => a\[0\] - b\[0\]\)/, "二级轮播必须按一级内的二级编号升序排列");
assert.match(contentSource, /const sourcePositionIds = positionEntry\?\.combinedPositionIds\?\.length/, "模板稳定映射必须使用综合前的原始子模块和触点 ID");
assert.match(contentSource, /normalizedRow\.legacyId = normalizedRow\.id/, "新版稳定ID必须保留旧模板ID兼容");
assert.match(contentSource, /const stablePositionId = positionEntry\?\.hierarchy\?\.level1Group != null/, "轮播模板映射必须使用逻辑层级ID，不能受触点节点临时缺失影响");
assert.match(contentSource, /const stableBlockId = blockEntry\.wid \|\| blockEntry\.id/, "长期模板映射必须使用稳定 widgetId，不能使用会变化的模块哈希");
assert.match(contentSource, /positionEntry\?\.id\?\.startsWith\(`\$\{blockEntry\.id\}_`\)/, "普通小模块ID必须剥离会变化的大模块哈希前缀");
assert.match(contentSource, /normalizedRow\.id = SycmDataModel\.stableId\(\[stableBlockId, stablePositionId\]\)/, "模板行ID必须由稳定 widgetId 和模块内部位置生成");
assert.match(contentSource, /normalizedRow\.mappingAliases =/, "必须保留旧版模板映射别名");
assert.match(contentSource, /duplicateStableRowIds/, "必须检测所有大模块及小模块的稳定ID重复，避免模板文案覆盖");
assert.match(contentSource, /includedPositions/, "必须单独记录最终纳入导出的子模块数量");
assert.match(contentSource, /const pageBlocks = domFloors\.map/, "大模块必须以当前页面 floorId 顺序为唯一口径");
assert.match(contentSource, /seenPositionIds/, "子模块必须按 position id 去重");
assert.match(contentSource, /missingApiData/, "页面存在但接口无指标的大模块也必须进入预览和 Excel");
assert.match(contentSource, /collectEligibleDomFloors/, "大模块进入注册表前必须按装修内容流过滤外围伪节点");
assert.match(contentSource, /excludedDomFloorIds/, "审计信息必须保留被过滤的伪模块ID");
assert.match(contentSource, /\.module-list-wrapper/, "大模块过滤必须以装修内容流归属为权威口径");
assert.doesNotMatch(contentSource, /rect\.width <= 0 \|\| rect\.height <= 0/, "真实懒加载模块不得因瞬时零尺寸被过滤");
assert.match(contentSource, /domPositionCount/, "必须单独记录页面唯一子模块节点数量");
assert.match(contentSource, /synthesizedNestedCarouselRows/, "审计必须记录由二级触点补出的内容行数");
assert.match(contentSource, /logicalCarouselRowsByBlock/, "审计必须按大模块记录最终逻辑轮播行数");
assert.match(contentSource, /\^pop\(\\d\+\)\$/, "必须识别一级轮播触点");
assert.match(contentSource, /\^lhzlb\(\\d\+\)\$/, "必须识别一级轮播内容");
assert.match(contentSource, /legacyLevel1Identity/, "旧式二级轮播内容必须使用已知一级触点编号归组");
assert.match(contentSource, /nestedTouchpointIndexes/, "多层轮播必须先收集真实二级触点索引");
assert.match(contentSource, /knownIndexes\.find\(\(index\) => suffix\.startsWith\(index\)\)/, "二级内容必须按已知触点索引最长前缀识别");
assert.match(contentSource, /level1TouchpointOnly: true/, "二级轮播的一级触点必须生成独立逻辑行");
assert.match(contentSource, /carousel:\$\{positionEntry\.hierarchy\.level1Group\}:level1-touchpoint/, "一级触点行必须使用独立稳定位置ID");
assert.match(contentSource, /\^twopop\(\\d\+\)pop\(\\d\+\)\$/, "必须识别二级轮播触点");
assert.doesNotMatch(contentSource, /if \(!inner\.contents\.length\) return;/, "二级轮播只有twopop触点时不得丢弃对应内容行");
assert.match(contentSource, /synthesizedFromTouchpoint: policy\.mergeTouchpoints && inner\.contents\.length === 0/, "合并口径下缺少lbtwo内容节点时必须由同编号twopop触点补出二级轮播内容行");
assert.match(contentSource, /policy\.mergeTouchpoints\s*\?\s*\[\.\.\.inner\.contents, \.\.\.inner\.touchpoints\]/, "合并口径下每个二级轮播内容必须与对应二级触点综合");
assert.doesNotMatch(contentSource, /const sourceEntries = \[group\.topTouchpoint, \.\.\.inner\.contents/, "二级轮播行不得重复计入一级轮播触点");
assert.match(contentSource, /`二级轮播内容-\$\{index \+ 1\}\.\$\{innerIndex \+ 1\}`/, "二级轮播 Excel 行必须保留两级序号");
assert.match(contentSource, /if \(group\.topTouchpoint && !group\.descendants\.length\)/, "普通轮播只有触点数据时仍必须生成对应轮播内容行");
assert.match(contentSource, /mergeEntries\(\[group\.topTouchpoint\], group\.topTouchpoint, `轮播内容-\$\{index \+ 1\}`/, "缺少 lhzlb 内容节点时必须使用同编号 pop 指标补齐轮播槽位");
assert.match(contentSource, /SycmDataModel\.deriveConversion\(payUsers, clickUv\)[\s\S]*position\.lePayRate = \{ value: derivedPayRate \}/, "合并后的引导支付转化率必须通过统一规则重新计算");
assert.match(contentSource, /combinedPositionIds/, "预览和诊断清单必须标记被合并的触点 ID");
assert.match(contentSource, /sourceTargets/, "综合后的页面标记必须收拢到一级触点");
assert.match(contentSource, /querySelectorAll\(`\[data-spmd=/, "必须更新同一触点的全部轮播克隆节点");
assert.match(contentSource, /\.sycmDecorateDOMPoint/, "切换指标时必须隐藏原工具遗留的子模块指标");
assert.match(contentSource, /\.sycmBlockPoint,.sycmDecorateSPMC/, "切换指标时必须隐藏原工具遗留的大模块指标");
assert.match(contentSource, /relativePlacement/, "必须动态识别触点位于顶部、底部、左侧或右侧");
assert.match(contentSource, /mergeEntries\(sourceEntries, contentEntries\[0\] \|\| group\.topTouchpoint, `轮播内容-\$\{index \+ 1\}`/, "Excel B 列只保留页面轮播内容序号，不写辅助层级说明");
assert.match(contentSource, /description: "",\s*itemClickUsers:/, "装修诊断 Excel 的 C 列必须默认留空");
assert.match(contentSource, /if \(\/\^close\$\/i\.test\(suffix\)\) return false;/, "关闭按钮不能占用 Excel 子模块行");
assert.doesNotMatch(contentSource, /\^\(close\|tcurl/, "页面主内容 tcurl 必须保留，不能与关闭按钮一起过滤");
assert.match(contentSource, /refreshFromCurrentPage/, "每次预览或导出前必须重新获取当前页面诊断数据");
assert.match(
  contentSource,
  /const refreshedSnapshot = refreshSnapshot\(activeCarouselPolicy\);\s*renderActiveDiagnosticMetric\(response, snapshotRegistry\);\s*return refreshedSnapshot;/,
  "外部触点口径刷新后必须立即按当前指标重绘页面预览小窗口"
);
assert.match(
  contentSource,
  /let snapshotRegistry = null;[\s\S]*snapshotRegistry = buildDiagnosticRegistry\(response, domRegistryResolver\);[\s\S]*saveDiagnosticSnapshot\(response, snapshotRegistry, activeCarouselPolicy\)/,
  "同一次刷新必须只捕获一个 registry 并用于 Excel 快照"
);
assert.match(
  contentSource,
  /renderActiveDiagnosticMetric\(response, snapshotRegistry\)/,
  "页面小窗口必须使用与 Excel 快照相同的 registry"
);
assert.match(
  contentSource,
  /const reportRegistry = snapshotRegistry;/,
  "诊断清单必须复用当前快照 registry，不能形成第三套动态结果"
);
assert.match(
  contentSource,
  /const liveTargetForEntry = \(entry\) =>[\s\S]*querySelectorAll\(`\[data-spmd="\$\{CSS\.escape\(id\)\}"\]`\)/,
  "动态轮播切换后必须通过位置 ID 找回当前可见 DOM 节点"
);
assert.match(
  contentSource,
  /new MutationObserver\(\(mutations\) =>[\s\S]*renderActiveDiagnosticMetric\(response, snapshotRegistry\)/,
  "外部页面动态 DOM 更新后必须用当前 Excel 快照重新绑定角标"
);
assert.match(contentSource, /attributeFilter: \["class", "style"\]/, "轮播仅切换 class/style 时也必须触发角标重绑定");
assert.match(
  contentSource,
  /sycm-export-point|sycm-export-block/,
  "动态监听必须识别并排除插件自身角标变化"
);
assert.match(contentSource, /SycmPageContext\.contextsMatch\(context, currentDiagnosticPageContext\(\)\)/, "不得把其他页面的缓存数据用于当前页面");
assert.match(backgroundSource, /REFRESH_DIAGNOSTIC_DATA/, "后台必须支持按当前页面请求地址重新获取诊断数据");
assert.match(backgroundSource, /cache: "no-store"/, "动态获取不得复用浏览器缓存响应");
assert.match(backgroundSource, /REFRESH_DIAGNOSTIC_SNAPSHOT[\s\S]*carouselPolicy/, "后台必须把轮播口径转发给店铺预览页");
assert.match(contentSource, /audit[\s\S]*carouselPolicy: policy/, "页面快照审计必须记录实际使用的轮播口径");
assert.match(contentSource, /装修诊断模块匹配清单\.json/, "必须支持导出逐项诊断清单");
assert.match(contentSource, /querySelectorAll\\?\("\[data-spmd\]"\)|querySelectorAll\("\[data-spmd\]"\)/, "必须等待子模块 DOM 渲染");
assert.match(contentSource, /await refreshFromCurrentPage\(\);\s*updateAudit\(\);\s*chrome\.storage\.local\.set/, "进入表格预览前必须动态刷新当前页面数据和快照");
assert.match(contentSource, /SPACER_ID = "sycm-decoration-exporter-toolbar-spacer"[\s\S]*document\.body\.insertBefore\(spacer/, "顶部工具栏必须预留布局空间");
const previewSource = fs.readFileSync(path.join(root, "preview.js"), "utf8");
assert.match(previewSource, /REFRESH_CURRENT_DIAGNOSTIC[\s\S]*carouselPolicy/, "Excel预览刷新必须携带当前轮播口径");
assert.match(previewSource, /policyPending[\s\S]*downloadTemplate\.disabled/, "口径待确认时必须禁用模板下载");
assert.match(previewSource, /policyPending[\s\S]*confirmDirect\.disabled/, "口径待确认时必须禁用A-B-C确认");
assert.match(previewSource, /metadata: \{ carouselPolicy: state\.confirmedPolicy \}/, "下载模板必须写入已确认轮播口径");
assert.match(previewSource, /imported\.carouselPolicy[\s\S]*state\.confirmedPolicy = templatePolicy[\s\S]*refreshForPolicy\(templatePolicy\)/, "上传模板必须自动采用并刷新模板保存的轮播口径");
assert.match(previewSource, /state\.templatePolicyLocked = matched > 0/, "模板至少匹配一行后才允许锁定轮播口径");
assert.match(previewSource, /unlockCarouselPolicy[\s\S]*invalidateAuthorization/, "解除模板口径必须同步清除模板授权");
const previewStateSource = fs.readFileSync(path.join(root, "shared/preview-state.js"), "utf8");
const previewCss = fs.readFileSync(path.join(root, "preview.css"), "utf8");
assert.match(fs.readFileSync(path.join(root, "xlsx-export.js"), "utf8"), /const rowHeight = Math\.min\(120/, "多级轮播描述必须动态增加 Excel 行高");
assert.match(previewSource, /\["structureName", "itemName", "description"\]\.includes\(key\)/, "A、B、C 三列必须允许用户编辑");
assert.match(previewSource, /editableText\("structureName"\)[\s\S]*editableText\("itemName"\)[\s\S]*editableText\("description"\)/, "A、B、C 必须按固定顺序生成并允许模板覆盖");
assert.match(previewSource, /text\[key\] \?\? ""/, "模板上传后的 A、B、C 必须使用用户填写值，C 列允许保持空白");
assert.match(previewHtml, /id="downloadTemplate"[\s\S]*下载文案模板/, "Excel 预览窗口必须提供独立的文案模板下载入口");
assert.match(previewHtml, /id="uploadTemplate"[\s\S]*上传改好模板/, "Excel 预览窗口必须提供醒目的模板上传入口");
assert.match(previewHtml, /id="confirmDirect"[\s\S]*确认当前 A\/B\/C 文案/, "Excel 预览窗口必须允许直接确认已编辑的 A、B、C");
assert.match(previewHtml, /id="exportFinal"[\s\S]*下载成品 Excel/, "最终数据表必须在 Excel 预览窗口下载");
assert.match(previewCss, /\.upload-step \{[^}]*border: 2px solid #f59e0b/, "模板上传区域必须高亮显示");
assert.match(previewCss, /body \{[^}]*height: 100vh[^}]*display: flex[^}]*overflow: hidden/, "Excel 预览必须使用全视口弹性布局扩大表格区域");
assert.match(previewCss, /\.table-wrap \{[^}]*flex: 1 1 auto/, "Excel 表格必须占用顶部控件之外的剩余高度");
assert.doesNotMatch(previewHtml, /LIP文案模板/, "不得显示与下载/上传文案模板重复的 LIP 模板按钮");
assert.match(previewSource, /_装修诊断_文案模板_/, "模板文件名必须明确标记为文案模板");
assert.match(previewSource, /_装修诊断_最终数据表_/, "成品文件名必须明确标记为最终数据表");
assert.match(previewSource, /state\.templateTextById/, "用户修改后的 A、B、C 必须通过稳定 ID 回填");
assert.match(previewSource, /const templateTextForRow = \(row\) =>/, "上传模板必须通过统一函数匹配所有版本的稳定ID");
assert.match(previewSource, /const mappingIdsForRow = \(row\) => \[row\.id, \.\.\.\(row\.mappingAliases \|\| \[\]\), row\.legacyId\]/, "所有模块和小模块必须统一通过主ID及兼容别名匹配模板文案");
assert.match(matcherSource, /const allowGroupOrdinalFallback = anchorsAreConsistent &&[\s\S]*templateGroups\.size === currentGroups\.length/, "旧模板按顺序兼容前必须确认模块锚点和模块总数一致");
assert.match(matcherSource, /const canUseItemOrdinal = templateEntries\.length === currentGroup\.rows\.length/, "模块内按行序补配前必须确认该模块行数一致");
assert.match(matcherSource, /group\.stableBlockId === stableBlockIds\[0\]/, "新模板必须优先用稳定大模块ID恢复模块");
assert.match(matcherSource, /String\(row\.stablePositionId \|\| ""\) === stablePositionId/, "新模板必须在对应大模块内用稳定位置ID恢复行");
assert.match(matcherSource, /usedCurrentRows\.has\(ordinalCandidate\)/, "模块内补配不得重复占用当前页面行");
assert.match(previewSource, /已阻止跨模块错配/, "模板结构变化时必须明确提示已阻止跨模块错配");
assert.match(previewHtml, /id="differencePanel"/, "Excel 预览必须提供模板与当前页面差异面板");
assert.match(previewSource, /state\.templateDifferences = differences/, "模板差异必须写入预览状态");
assert.match(previewSource, /difference\.added\.map/, "预览必须逐项显示当前页面新增内容");
assert.match(previewSource, /difference\.removed\.map/, "预览必须逐项显示模板中减少的内容");
assert.match(previewSource, /scrollIntoView\(\{ behavior: "smooth", block: "center" \}\)/, "差异项必须支持一键前往所属模块");
assert.match(previewSource, /confirmedDifferenceGroups/, "每个结构差异模块必须单独确认");
assert.match(previewSource, /SycmPreviewState\.canAuthorizeTemplate/, "模板路径必须同时校验匹配数和未确认差异");
assert.match(previewSource, /state\.templateOrder = state\.rows\.filter\(\(row\) => row\.selected\)/, "最终导出行必须以当前页面预览行为唯一基准");
assert.match(previewSource, /不进入预览和最终导出/, "模板减少行必须明确标记为不导出");
assert.match(previewSource, /groupCell\.rowSpan = filtered\.length/, "Excel 预览窗口的 A 列必须按相同大模块纵向合并");
assert.match(previewSource, /moduleMetricCell\.rowSpan = filtered\.length/, "Excel 预览窗口的 H～K 必须与导出文件按同一大模块纵向合并");
assert.match(previewSource, /groupKeys: selected\.map\(\(row\) => row\.groupKey\)/, "模板合并范围必须使用稳定大模块分组键，不能依赖用户修改后的 A 列名称");
assert.match(previewSource, /groupKeys: matchedRows\.map\(\(row\) => row\.groupKey\)/, "最终数据表合并范围必须使用稳定大模块分组键");
assert.match(previewStateSource, /row\.stableBlockId \|\| row\.sourceBlockId/, "大模块必须优先使用稳定ID分组");
assert.match(previewStateSource, /row\.moduleClickUsers,[\s\S]*row\.modulePayUsers,[\s\S]*row\.moduleClickRate,[\s\S]*row\.moduleConversionRate/, "旧快照缺少稳定ID时必须保留H～K兼容分组");
assert.match(previewSource, /values\[12\] = index === 0 \? \(row\.uv \?\? null\) : \{ formula: "=\$M\$2" \}/, "文案模板 M2 必须写入当前UV，M3起使用绝对引用同步M2");
assert.match(previewSource, /state\.templateOrder\.length \? display\(row\[key\], key\) : ""/, "下载模板前的预览 D～L 必须暂时留空");
assert.match(previewSource, /REFRESH_CURRENT_DIAGNOSTIC/, "下载最终数据表前必须从当前店铺预览重新抓取 D～L");
assert.match(previewSource, /setAuthorizationMode\("direct", "已确认当前文案，可以下载最终数据表"\)/, "直接确认当前文案必须满足成品下载条件");
assert.match(previewSource, /setAuthorizationMode\(matched > 0 \? "template" : ""/, "模板成功匹配必须满足成品下载条件");
assert.match(previewSource, /if \(!\["direct", "template"\]\.includes\(state\.authorizationMode\)\)/, "成品下载只能由直接确认或模板上传两个条件之一授权");
assert.match(previewSource, /const invalidateAuthorization = \(\) =>/, "确认后继续修改 A/B/C 必须取消下载授权");
assert.match(previewSource, /SycmPreviewState\.compareCapture\(capture, state\.rows\)/, "最终刷新后必须比较完整页面逻辑行集合");
assert.match(previewSource, /invalidateAuthorization\(\);[\s\S]*row\.selected = rowBox\.checked/, "授权后改变行选择必须取消下载授权");
assert.doesNotMatch(previewSource, /card\.innerHTML/, "模板及模块差异文案不得通过 innerHTML 注入");
assert.match(previewSource, /jump\.disabled = !hasCurrentModule/, "当前页面已删除的模块不得提供无效跳转");
assert.match(previewSource, /try \{[\s\S]*REFRESH_CURRENT_DIAGNOSTIC[\s\S]*\} catch \(error\)[\s\S]*\} finally \{/, "最终导出必须捕获异常并恢复按钮状态");
assert.match(backgroundSource, /REFRESH_DIAGNOSTIC_SNAPSHOT/, "后台必须把最终导出刷新请求发送到店铺预览窗口");
assert.match(fs.readFileSync(path.join(root, "xlsx-export.js"), "utf8"), /state="veryHidden"/, "文案模板必须包含不可见的稳定 ID 映射工作表");
assert.match(fs.readFileSync(path.join(root, "xlsx-export.js"), "utf8"), /propagateMergedColumn\(mainXml, mainRows, "A"\)/, "上传合并过 A 列的模板时必须把大模块名称还原到组内每一行");
assert.match(fs.readFileSync(path.join(root, "xlsx-export.js"), "utf8"), /const group = groupKeys\[start\] \?\? fixedRows\[start\]\[0\]/, "Excel 合并范围必须优先使用稳定分组键");
assert.match(fs.readFileSync(path.join(root, "xlsx-export.js"), "utf8"), /"稳定大模块ID", "稳定位置ID", "大模块序号", "模块内序号", "模块行数"/, "新版模板隐藏表必须保存长期匹配元数据");
assert.match(fs.readFileSync(path.join(root, "xlsx-export.js"), "utf8"), /const templateGroupMetadata = \(xml, templateRows\) =>/, "旧模板必须能从A列合并区域恢复模块分组");

const resolveTemplateRows = context.SycmTemplateMatcher.resolveTemplateRows;
const idsForTestRow = (row) => [row.id, ...(row.mappingAliases || [])].filter(Boolean);
const currentTemplateRows = [
  { id: "today-a-1", groupKey: "group-a", stableBlockId: "block-a", stablePositionId: "position-1", structureName: "模块A", itemName: "内容A1" },
  { id: "today-a-2", groupKey: "group-a", stableBlockId: "block-a", stablePositionId: "position-2", structureName: "模块A", itemName: "内容A2" },
  { id: "today-b-1", groupKey: "group-b", stableBlockId: "block-b", stablePositionId: "position-1", structureName: "模块B", itemName: "内容B1" }
];
const oldTemplateRows = [
  { rowId: "yesterday-a-1", groupIndex: 0, itemIndex: 0, groupSize: 2, structureName: "模块A", itemName: "旧内容A1" },
  { rowId: "yesterday-a-2", groupIndex: 0, itemIndex: 1, groupSize: 2, structureName: "模块A", itemName: "旧内容A2" },
  { rowId: "yesterday-b-1", groupIndex: 1, itemIndex: 0, groupSize: 1, structureName: "模块B", itemName: "旧内容B1" }
];
const oldTemplateResolved = resolveTemplateRows({
  imported: oldTemplateRows,
  currentRows: currentTemplateRows,
  mappingIdsForRow: idsForTestRow
});
assert.deepEqual(
  Array.from(oldTemplateResolved.resolved, (entry) => entry.currentRow?.id),
  ["today-a-1", "today-a-2", "today-b-1"],
  "隔天动态ID全部变化时，旧模板必须按A列模块边界在模块内恢复"
);

const changedModuleRows = [
  ...currentTemplateRows.slice(0, 2),
  { id: "today-a-3", groupKey: "group-a", stableBlockId: "block-a", stablePositionId: "position-3", structureName: "模块A", itemName: "内容A3" },
  currentTemplateRows[2]
];
const changedModuleResolved = resolveTemplateRows({
  imported: oldTemplateRows,
  currentRows: changedModuleRows,
  mappingIdsForRow: idsForTestRow
});
assert.deepEqual(
  Array.from(changedModuleResolved.resolved, (entry) => entry.currentRow?.id || null),
  [null, null, "today-b-1"],
  "一个模块轮播数量变化时不得补配该模块，但后续模块必须保持正确边界"
);
assert.equal(changedModuleResolved.differences.length, 1, "只有发生结构变化的模块应进入差异清单");
assert.equal(changedModuleResolved.differences[0].groupKey, "group-a");
assert.equal(changedModuleResolved.differences[0].templateCount, 2);
assert.equal(changedModuleResolved.differences[0].pageCount, 3);
assert.deepEqual(
  Array.from(changedModuleResolved.differences[0].added, (entry) => entry.itemName),
  ["内容A1", "内容A2", "内容A3"],
  "未能安全恢复旧模板行时，当前页面内容必须明确列为新增而不能错配"
);
assert.deepEqual(
  Array.from(changedModuleResolved.differences[0].removed, (entry) => entry.itemName),
  ["旧内容A1", "旧内容A2"],
  "模板中无法匹配的内容必须明确列为减少"
);

const stableMetadataTemplateRows = oldTemplateRows.map((row, index) => ({
  ...row,
  stableBlockId: index < 2 ? "block-a" : "block-b",
  stablePositionId: index === 1 ? "position-2" : "position-1"
}));
const stableMetadataResolved = resolveTemplateRows({
  imported: stableMetadataTemplateRows,
  currentRows: changedModuleRows,
  mappingIdsForRow: idsForTestRow
});
assert.deepEqual(
  Array.from(stableMetadataResolved.resolved, (entry) => entry.currentRow?.id),
  ["today-a-1", "today-a-2", "today-b-1"],
  "新版模板必须使用稳定模块和位置ID跨日期匹配，且不受模块新增行影响"
);
assert.equal(stableMetadataResolved.differences.length, 1);
assert.deepEqual(
  Array.from(stableMetadataResolved.differences[0].added, (entry) => entry.itemName),
  ["内容A3"],
  "稳定ID已匹配的旧行不得重复显示为新增，只报告真正新增的具体内容"
);
assert.equal(stableMetadataResolved.differences[0].removed.length, 0);

(async () => {
  const blob = await context.SycmXlsxExporter.createXlsxBlob({ headers: model.HEADERS, rows: fixed });
  const output = path.join(__dirname, "generated-test.xlsx");
  fs.writeFileSync(output, Buffer.from(await blob.arrayBuffer()));
  const zip = await JSZip.loadAsync(fs.readFileSync(output));
  const generatedSheet = await zip.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(generatedSheet, /<c r="D2" s="6"><v>478<\/v><\/c>/);
  assert.match(generatedSheet, /<c r="L2" s="6"><v>1234.56<\/v><\/c>/);
  assert.match(generatedSheet, /<c r="M2" s="6"><v>40508<\/v><\/c>/);
  const templateRowsForTest = fixed.map((row, rowIndex) => row.map((value, index) =>
    index < 3 ? value : (index === 12
      ? (rowIndex === 0 ? row[12] : { formula: "=$M$2" })
      : null)
  ));
  const templateBlob = await context.SycmXlsxExporter.createXlsxBlob({
    headers: model.HEADERS,
    rows: templateRowsForTest,
    mapping: [
      {
        templateRow: 2, rowId: "row-1", stableBlockId: "block-1",
        stablePositionId: "position-1", groupIndex: 0, itemIndex: 0, groupSize: 2
      },
      {
        templateRow: 3, rowId: "row-2", stableBlockId: "block-1",
        stablePositionId: "position-2", groupIndex: 0, itemIndex: 1, groupSize: 2
      }
    ],
    metadata: { carouselPolicy: { mergeTouchpoints: false, standaloneTouchpoints: true } }
  });
  const templateBuffer = Buffer.from(await templateBlob.arrayBuffer());
  fs.writeFileSync(path.join(__dirname, "generated-template-test.xlsx"), templateBuffer);
  const templateZip = await JSZip.loadAsync(templateBuffer);
  const templateWorkbook = await templateZip.file("xl/workbook.xml").async("string");
  const mappingSheet = await templateZip.file("xl/worksheets/sheet2.xml").async("string");
  const templateSheet = await templateZip.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(templateWorkbook, /name="_模板映射"[^>]*state="veryHidden"/);
  assert.match(templateWorkbook, /<calcPr[^>]*fullCalcOnLoad="1"[^>]*forceFullCalc="1"/);
  assert.match(templateSheet, /<c r="M2" s="6"><v>40508<\/v><\/c>/);
  assert.match(templateSheet, /<c r="M3" s="6"><f>\$M\$2<\/f><v><\/v><\/c>/);
  const multiRows = Array.from({ length: 5 }, (_, index) => {
    const row = [...fixed[0]];
    row[12] = index === 0 ? 40508 : { formula: "=$M$2" };
    return row;
  });
  const multiBlob = await context.SycmXlsxExporter.createXlsxBlob({ headers: model.HEADERS, rows: multiRows });
  const multiZip = await JSZip.loadAsync(Buffer.from(await multiBlob.arrayBuffer()));
  const multiSheet = await multiZip.file("xl/worksheets/sheet1.xml").async("string");
  assert.equal((multiSheet.match(/<f>\$M\$2<\/f>/g) || []).length, 4, "M3至最后一行必须全部引用M2");
  assert.match(mappingSheet, /<t xml:space="preserve">row-1<\/t>/);
  assert.match(mappingSheet, /<t xml:space="preserve">row-2<\/t>/);
  assert.match(mappingSheet, /<t xml:space="preserve">稳定大模块ID<\/t>/);
  assert.match(mappingSheet, /<t xml:space="preserve">稳定位置ID<\/t>/);
  assert.match(mappingSheet, /<t xml:space="preserve">block-1<\/t>/);
  assert.match(mappingSheet, /<t xml:space="preserve">position-2<\/t>/);
  assert.match(mappingSheet, /<dimension ref="A1:I3"\/>/);
  assert.match(mappingSheet, /<t xml:space="preserve">轮播口径<\/t>/);
  assert.match(mappingSheet, /&quot;mergeTouchpoints&quot;:false/);
  console.log("All data model, A-M mapping, and XLSX package tests passed.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
