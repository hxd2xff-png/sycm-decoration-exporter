(() => {
  const resolveTemplateRows = ({ imported, currentRows, mappingIdsForRow }) => {
    const currentByAnyId = new Map(currentRows.flatMap((row) =>
      mappingIdsForRow(row).map((id) => [id, row])
    ));
    const groupMap = new Map();
    currentRows.forEach((row) => {
      if (!groupMap.has(row.groupKey)) groupMap.set(row.groupKey, []);
      groupMap.get(row.groupKey).push(row);
    });
    const currentGroups = [...groupMap.entries()].map(([key, rows], groupIndex) => ({
      key,
      rows,
      groupIndex,
      stableBlockId: String(rows[0]?.stableBlockId || "")
    }));
    const currentGroupByRow = new Map(currentGroups.flatMap((group) =>
      group.rows.map((row) => [row, group])
    ));
    const templateGroups = new Map();
    imported.forEach((row, index) => {
      if (!templateGroups.has(row.groupIndex)) templateGroups.set(row.groupIndex, []);
      templateGroups.get(row.groupIndex).push({ row, index });
    });

    const directRows = imported.map((row) => currentByAnyId.get(row.rowId) || null);
    const usedCurrentRows = new Set(directRows.filter(Boolean));
    const directGroupAnchors = new Map();
    imported.forEach((templateRow, index) => {
      const currentGroup = currentGroupByRow.get(directRows[index]);
      if (!currentGroup) return;
      if (!directGroupAnchors.has(templateRow.groupIndex)) {
        directGroupAnchors.set(templateRow.groupIndex, new Set());
      }
      directGroupAnchors.get(templateRow.groupIndex).add(currentGroup.groupIndex);
    });
    const anchorsAreConsistent = [...directGroupAnchors.entries()].every(([templateGroupIndex, indexes]) =>
      indexes.size === 1 && indexes.has(templateGroupIndex)
    );
    const allowGroupOrdinalFallback = anchorsAreConsistent &&
      templateGroups.size === currentGroups.length;
    const resolved = imported.map((templateRow, index) => ({
      templateRow,
      currentRow: directRows[index]
    }));
    let compatibilityCount = 0;
    const templateToCurrentGroup = new Map();

    [...templateGroups.entries()].forEach(([templateGroupIndex, templateEntries]) => {
      const anchorIndexes = directGroupAnchors.get(templateGroupIndex);
      let currentGroup = anchorIndexes?.size === 1
        ? currentGroups[[...anchorIndexes][0]]
        : null;
      if (!currentGroup) {
        const stableBlockIds = [...new Set(templateEntries
          .map(({ row }) => String(row.stableBlockId || ""))
          .filter(Boolean))];
        if (stableBlockIds.length === 1) {
          const candidates = currentGroups.filter((group) => group.stableBlockId === stableBlockIds[0]);
          if (candidates.length === 1) currentGroup = candidates[0];
        }
      }
      if (!currentGroup && allowGroupOrdinalFallback) {
        currentGroup = currentGroups[templateGroupIndex] || null;
      }
      if (!currentGroup) return;
      templateToCurrentGroup.set(templateGroupIndex, currentGroup);
      const canUseItemOrdinal = templateEntries.length === currentGroup.rows.length;
      templateEntries.forEach(({ row: templateRow, index }) => {
        if (resolved[index].currentRow) return;
        let candidate = null;
        if (templateRow.stablePositionId) {
          const stablePositionId = String(templateRow.stablePositionId);
          const positionCandidates = currentGroup.rows.filter((row) =>
            String(row.stablePositionId || "") === stablePositionId && !usedCurrentRows.has(row)
          );
          if (positionCandidates.length === 1) candidate = positionCandidates[0];
        }
        if (!candidate && canUseItemOrdinal) {
          const ordinalCandidate = currentGroup.rows[templateRow.itemIndex] || null;
          if (ordinalCandidate && !usedCurrentRows.has(ordinalCandidate)) candidate = ordinalCandidate;
        }
        if (candidate) {
          resolved[index].currentRow = candidate;
          usedCurrentRows.add(candidate);
          compatibilityCount++;
        }
      });
    });

    const missingGroups = [...new Set(resolved
      .filter(({ currentRow }) => !currentRow)
      .map(({ templateRow }) =>
        templateRow.structureName || `第 ${Number(templateRow.groupIndex) + 1} 个大模块`
      )
    )];
    const matchedTemplateRows = new Set();
    const matchedCurrentRows = new Set();
    resolved.forEach(({ templateRow, currentRow }) => {
      if (!currentRow) return;
      matchedTemplateRows.add(templateRow);
      matchedCurrentRows.add(currentRow);
    });
    const pageRows = currentRows.map((currentRow) => ({
      currentRow,
      templateRow: resolved.find((entry) => entry.currentRow === currentRow)?.templateRow || null
    }));
    const differences = [];
    [...templateGroups.entries()].forEach(([templateGroupIndex, templateEntries]) => {
      const currentGroup = templateToCurrentGroup.get(templateGroupIndex) || null;
      const added = (currentGroup?.rows || [])
        .filter((row) => !matchedCurrentRows.has(row))
        .map((row) => ({
          type: "added",
          row,
          itemName: row.itemName || "",
          rowId: row.id || ""
        }));
      const removed = templateEntries
        .map(({ row }) => row)
        .filter((row) => !matchedTemplateRows.has(row))
        .map((row) => ({
          type: "removed",
          templateRow: row,
          itemName: row.itemName || "",
          rowId: row.rowId || ""
        }));
      if (!added.length && !removed.length) return;
      differences.push({
        groupKey: currentGroup?.key || `template-group-${templateGroupIndex}`,
        templateGroupIndex,
        currentGroupIndex: currentGroup?.groupIndex ?? null,
        stableBlockId: currentGroup?.stableBlockId ||
          templateEntries.find(({ row }) => row.stableBlockId)?.row.stableBlockId || "",
        moduleName: currentGroup?.rows[0]?.structureName ||
          templateEntries[0]?.row?.structureName ||
          `第 ${Number(templateGroupIndex) + 1} 个大模块`,
        templateModuleName: templateEntries[0]?.row?.structureName || "",
        templateCount: templateEntries.length,
        pageCount: currentGroup?.rows.length || 0,
        added,
        removed
      });
    });
    currentGroups
      .filter((group) => ![...templateToCurrentGroup.values()].includes(group))
      .forEach((group) => {
        differences.push({
          groupKey: group.key,
          templateGroupIndex: null,
          currentGroupIndex: group.groupIndex,
          stableBlockId: group.stableBlockId,
          moduleName: group.rows[0]?.structureName || `第 ${group.groupIndex + 1} 个大模块`,
          templateModuleName: "",
          templateCount: 0,
          pageCount: group.rows.length,
          added: group.rows.map((row) => ({
            type: "added",
            row,
            itemName: row.itemName || "",
            rowId: row.id || ""
          })),
          removed: []
        });
      });
    differences.sort((a, b) =>
      (a.currentGroupIndex ?? Number.MAX_SAFE_INTEGER) -
      (b.currentGroupIndex ?? Number.MAX_SAFE_INTEGER) ||
      (a.templateGroupIndex ?? Number.MAX_SAFE_INTEGER) -
      (b.templateGroupIndex ?? Number.MAX_SAFE_INTEGER)
    );
    return { resolved, pageRows, differences, compatibilityCount, missingGroups };
  };

  globalThis.SycmTemplateMatcher = { resolveTemplateRows };
})();
