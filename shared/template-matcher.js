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
    return { resolved, compatibilityCount, missingGroups };
  };

  globalThis.SycmTemplateMatcher = { resolveTemplateRows };
})();
