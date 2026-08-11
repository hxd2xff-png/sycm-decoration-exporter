(() => {
  const own = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);
  const blockIdentity = (row) =>
    String(row.stableBlockId || row.sourceBlockId || "");
  const rowIdentity = (row) => String(
    row.id ||
    `${blockIdentity(row)}|${row.stablePositionId || row.sourcePositionIds?.join(",") || row.itemName || ""}`
  );
  const groupRows = (rows) => {
    let fallbackOrdinal = -1;
    let previousFallback = Symbol("first");
    return rows.map((row) => {
      const stableBlock = blockIdentity(row);
      let groupKey;
      if (stableBlock) {
        groupKey = `stable-block:${stableBlock}`;
      } else {
        const fallback = JSON.stringify([
          row.structureName,
          row.moduleClickUsers,
          row.modulePayUsers,
          row.moduleClickRate,
          row.moduleConversionRate,
          row.moduleGuidePayAmount
        ]);
        if (fallback !== previousFallback) {
          fallbackOrdinal++;
          previousFallback = fallback;
        }
        groupKey = `legacy-module-group-${fallbackOrdinal}`;
      }
      return { ...row, groupKey };
    });
  };
  const captureRows = (rows) => ({
    records: rows.map((row) => ({
      id: rowIdentity(row),
      blockId: blockIdentity(row),
      label: row.itemName || row.structureName || rowIdentity(row)
    })),
    selectedIds: rows.filter((row) => row.selected).map(rowIdentity)
  });
  const compareCapture = (capture, rows) => {
    const current = captureRows(rows);
    const beforeById = new Map((capture?.records || []).map((record) => [record.id, record]));
    const afterById = new Map(current.records.map((record) => [record.id, record]));
    const added = current.records.filter((record) => !beforeById.has(record.id));
    const removed = (capture?.records || []).filter((record) => !afterById.has(record.id));
    const moved = current.records.filter((record) => {
      const before = beforeById.get(record.id);
      return before && before.blockId !== record.blockId;
    });
    const beforeOrder = (capture?.records || []).map((record) => record.id);
    const afterOrder = current.records.map((record) => record.id);
    const reordered = !added.length && !removed.length &&
      beforeOrder.some((id, index) => id !== afterOrder[index]);
    return {
      ok: !added.length && !removed.length && !moved.length && !reordered,
      added,
      removed,
      moved,
      reordered,
      current
    };
  };
  const canAuthorizeTemplate = ({ matched, pending }) =>
    Number(matched) > 0 && Number(pending) === 0;
  const policyGate = ({ pending, busy = false }) => ({
    blocked: Boolean(pending || busy),
    message: busy
      ? "正在按新口径重新读取页面数据…"
      : (pending ? "轮播数据口径已修改，请先确认当前口径" : "")
  });
  const editableValue = (row, key) =>
    own(row.custom, key) ? String(row.custom[key] ?? "") : String(row[key] ?? "");
  const captureSelection = (rows) =>
    new Map(rows.map((row) => [rowIdentity(row), row.selected !== false]));
  const restoreSelection = (rows, previous) => rows.map((row) => ({
    ...row,
    selected: previous?.has(rowIdentity(row))
      ? previous.get(rowIdentity(row))
      : row.selected !== false
  }));
  const applyTemplateSelection = (rows, resolved) => {
    const matchedRows = new Set(
      (resolved || []).map((entry) => entry.currentRow).filter(Boolean)
    );
    rows.forEach((row) => {
      row.selected = matchedRows.has(row);
    });
    return rows.filter((row) => row.selected);
  };

  globalThis.SycmPreviewState = {
    blockIdentity,
    rowIdentity,
    groupRows,
    captureRows,
    compareCapture,
    canAuthorizeTemplate,
    policyGate,
    editableValue,
    captureSelection,
    restoreSelection,
    applyTemplateSelection
  };
})();
