(() => {
  const xmlEscape = (value) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  const colName = (index) => {
    let result = "";
    for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
      result = String.fromCharCode(65 + ((n - 1) % 26)) + result;
    }
    return result;
  };
  const cell = (row, col, value, style) => {
    const ref = `${colName(col)}${row}`;
    if (value == null || value === "") return `<c r="${ref}" s="${style}"/>`;
    if (typeof value === "object" && typeof value.formula === "string") {
      const formula = value.formula.replace(/^=/, "");
      return `<c r="${ref}" s="${style}"><f>${xmlEscape(formula)}</f><v></v></c>`;
    }
    if (typeof value === "number") return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
    return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
  };
  const buildSheet = (headers, fixedRows, groupKeys = []) => {
    const rowsXml = [];
    rowsXml.push(`<row r="1" ht="30" customHeight="1">${headers.map((v, i) => cell(1, i, v, i === 12 ? 3 : (i >= 6 ? 2 : 1))).join("")}</row>`);
    fixedRows.forEach((values, index) => {
      const r = index + 2;
      const description = String(values[2] ?? "");
      const visualLines = Math.max(description.split(/\r?\n/).length, Math.ceil(description.length / 36));
      const rowHeight = Math.min(120, Math.max(26, 18 * visualLines));
      rowsXml.push(`<row r="${r}" ht="${rowHeight}" customHeight="1">${values.map((v, i) => {
        const style = [5, 5, 5, 6, 6, 7, 7, 6, 6, 7, 7, 6, 6][i];
        return cell(r, i, v, style);
      }).join("")}</row>`);
    });

    const merges = [];
    let start = 0;
    while (start < fixedRows.length) {
      const group = groupKeys[start] ?? fixedRows[start][0];
      let end = start;
      while (end + 1 < fixedRows.length && (groupKeys[end + 1] ?? fixedRows[end + 1][0]) === group) end++;
      if (end > start) {
        for (const col of ["A", "H", "I", "J", "K", "L"]) merges.push(`${col}${start + 2}:${col}${end + 2}`);
      }
      start = end + 1;
    }
    const mergeXml = merges.length
      ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>`
      : "";
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:M${fixedRows.length + 1}"/>
  <sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <cols>
    <col min="1" max="1" width="18" customWidth="1"/><col min="2" max="2" width="20" customWidth="1"/>
    <col min="3" max="3" width="28" customWidth="1"/><col min="4" max="5" width="13" customWidth="1"/>
    <col min="6" max="7" width="18" customWidth="1"/><col min="8" max="9" width="16" customWidth="1"/>
    <col min="10" max="11" width="16" customWidth="1"/><col min="12" max="12" width="18" customWidth="1"/>
    <col min="13" max="13" width="13" customWidth="1"/>
  </cols>
  <sheetData>${rowsXml.join("")}</sheetData>
  <autoFilter ref="A1:M${fixedRows.length + 1}"/>${mergeXml}
</worksheet>`;
  };
  const buildMappingSheet = (mapping, metadata = {}) => {
    const carouselPolicy = metadata.carouselPolicy
      ? JSON.stringify(metadata.carouselPolicy)
      : "";
    const rows = [
      `<row r="1">${[
        "模板行", "数据ID", "稳定大模块ID", "稳定位置ID", "大模块序号", "模块内序号", "模块行数",
        "轮播口径", carouselPolicy
      ].map((value, index) => cell(1, index, value, 1)).join("")}</row>`,
      ...mapping.map((entry, index) => {
        const r = index + 2;
        return `<row r="${r}">${[
          entry.templateRow,
          entry.rowId,
          entry.stableBlockId,
          entry.stablePositionId,
          entry.groupIndex,
          entry.itemIndex,
          entry.groupSize
        ].map((value, column) => cell(r, column, value, column === 1 ? 5 : 6)).join("")}</row>`;
      })
    ];
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:I${mapping.length + 1}"/>
  <sheetData>${rows.join("")}</sheetData>
</worksheet>`;
  };
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1"><numFmt numFmtId="164" formatCode="0.00%"/></numFmts>
  <fonts count="3">
    <font><sz val="10"/><name val="Microsoft YaHei"/></font>
    <font><b/><color rgb="FFFFFFFF"/><sz val="9"/><name val="Microsoft YaHei UI"/></font>
    <font><b/><sz val="12"/><name val="Microsoft YaHei"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF305496"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF203764"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFE4EDDB"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="2"><border/><border><left style="thin"><color rgb="FF2B2B2B"/></left><right style="thin"><color rgb="FF2B2B2B"/></right><top style="thin"><color rgb="FF2B2B2B"/></top><bottom style="thin"><color rgb="FF2B2B2B"/></bottom><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="8">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="2" fillId="4" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  const contentTypes = (hasMapping) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>${hasMapping ? '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' : ""}<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
  const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const workbook = (hasMapping) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="装修诊断" sheetId="1" r:id="rId1"/>${hasMapping ? '<sheet name="_模板映射" sheetId="2" state="veryHidden" r:id="rId2"/>' : ""}</sheets><calcPr calcId="0" fullCalcOnLoad="1" forceFullCalc="1"/></workbook>`;
  const workbookRels = (hasMapping) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>${hasMapping ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' : '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'}</Relationships>`;

  const createXlsxBlob = async ({ headers, rows, groupKeys = [], mapping = [], metadata = {} }) => {
    const hasMapping = mapping.length > 0;
    const zip = new JSZip();
    zip.file("[Content_Types].xml", contentTypes(hasMapping));
    zip.folder("_rels").file(".rels", rootRels);
    const xl = zip.folder("xl");
    xl.file("workbook.xml", workbook(hasMapping));
    xl.file("styles.xml", styles);
    xl.folder("_rels").file("workbook.xml.rels", workbookRels(hasMapping));
    xl.folder("worksheets").file("sheet1.xml", buildSheet(headers, rows, groupKeys));
    if (hasMapping) xl.folder("worksheets").file("sheet2.xml", buildMappingSheet(mapping, metadata));
    return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
  };
  const exportXlsx = async ({ headers, rows, groupKeys = [], mapping = [], metadata = {}, fileName }) => {
    const blob = await createXlsxBlob({ headers, rows, groupKeys, mapping, metadata });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };
  const sheetRows = (xml, sharedStrings = []) => {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    if (doc.querySelector("parsererror")) throw new Error("Excel 工作表 XML 无法读取");
    return [...doc.querySelectorAll("sheetData > row")].map((row) => {
      const values = {};
      [...row.querySelectorAll(":scope > c")].forEach((node) => {
        const ref = node.getAttribute("r") || "";
        const col = ref.replace(/\d+/g, "");
        const raw = node.querySelector("v")?.textContent ?? "";
        values[col] = node.getAttribute("t") === "s"
          ? (sharedStrings[Number(raw)] ?? "")
          : (node.querySelector("is")?.textContent ?? raw);
      });
      return { number: Number(row.getAttribute("r")), values };
    });
  };
  const propagateMergedColumn = (xml, rows, column) => {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const byNumber = new Map(rows.map((row) => [row.number, row]));
    [...doc.querySelectorAll("mergeCells > mergeCell")].forEach((merge) => {
      const ref = merge.getAttribute("ref") || "";
      const match = ref.match(new RegExp(`^${column}(\\d+):${column}(\\d+)$`));
      if (!match) return;
      const start = Number(match[1]);
      const end = Number(match[2]);
      const value = byNumber.get(start)?.values?.[column] ?? "";
      for (let rowNumber = start; rowNumber <= end; rowNumber++) {
        const row = byNumber.get(rowNumber);
        if (row && !row.values[column]) row.values[column] = value;
      }
    });
  };
  const templateGroupMetadata = (xml, templateRows) => {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const mergedGroups = [...doc.querySelectorAll("mergeCells > mergeCell")]
      .map((merge) => (merge.getAttribute("ref") || "").match(/^A(\d+):A(\d+)$/))
      .filter(Boolean)
      .map((match) => ({ start: Number(match[1]), end: Number(match[2]) }));
    const groupToken = (rowNumber) => {
      const merged = mergedGroups.find((range) => rowNumber >= range.start && rowNumber <= range.end);
      return merged ? `merged-${merged.start}` : `single-${rowNumber}`;
    };
    const groups = new Map();
    [...templateRows].sort((a, b) => a - b).forEach((rowNumber) => {
      const token = groupToken(rowNumber);
      if (!groups.has(token)) groups.set(token, []);
      groups.get(token).push(rowNumber);
    });
    const metadata = new Map();
    [...groups.values()].forEach((rowNumbers, groupIndex) => {
      rowNumbers.forEach((rowNumber, itemIndex) => metadata.set(rowNumber, {
        groupIndex,
        itemIndex,
        groupSize: rowNumbers.length
      }));
    });
    return metadata;
  };
  const importTemplate = async (file, expectedHeaders) => {
    const zip = await JSZip.loadAsync(await file.arrayBuffer());
    const mainFile = zip.file("xl/worksheets/sheet1.xml");
    const mappingFile = zip.file("xl/worksheets/sheet2.xml");
    if (!mainFile || !mappingFile) throw new Error("这不是本插件下载的文案模板，缺少隐藏映射表");
    const sharedStringsFile = zip.file("xl/sharedStrings.xml");
    const [mainXml, mappingXml, sharedStringsXml] = await Promise.all([
      mainFile.async("string"),
      mappingFile.async("string"),
      sharedStringsFile ? sharedStringsFile.async("string") : Promise.resolve("")
    ]);
    const sharedStrings = sharedStringsXml
      ? [...new DOMParser().parseFromString(sharedStringsXml, "application/xml").querySelectorAll("sst > si")]
        .map((node) => node.textContent || "")
      : [];
    const mainRows = sheetRows(mainXml, sharedStrings);
    const mappingRows = sheetRows(mappingXml, sharedStrings);
    const mappingHeader = mappingRows.find((row) => row.number === 1)?.values || {};
    propagateMergedColumn(mainXml, mainRows, "A");
    const header = mainRows.find((row) => row.number === 1)?.values || {};
    ["A", "B", "C"].forEach((col, index) => {
      if (header[col] !== expectedHeaders[index]) throw new Error(`模板 ${col}1 标题不正确，请使用插件下载的原始模板`);
    });
    const mainByNumber = new Map(mainRows.map((row) => [row.number, row.values]));
    const dataMappingRows = mappingRows.filter((row) => row.number > 1);
    const derivedGroups = templateGroupMetadata(
      mainXml,
      dataMappingRows.map((row) => Number(row.values.A)).filter(Boolean)
    );
    const rows = dataMappingRows.map((mappingRow) => {
      const templateRow = Number(mappingRow.values.A);
      const rowId = String(mappingRow.values.B || "");
      const values = mainByNumber.get(templateRow);
      if (!templateRow || !rowId || !values) throw new Error("模板行与隐藏映射不一致，请重新下载模板");
      const derived = derivedGroups.get(templateRow) || {};
      return {
        rowId,
        stableBlockId: String(mappingRow.values.C || ""),
        stablePositionId: String(mappingRow.values.D || ""),
        groupIndex: Number.isFinite(Number(mappingRow.values.E))
          ? Number(mappingRow.values.E)
          : derived.groupIndex,
        itemIndex: Number.isFinite(Number(mappingRow.values.F))
          ? Number(mappingRow.values.F)
          : derived.itemIndex,
        groupSize: Number.isFinite(Number(mappingRow.values.G)) && Number(mappingRow.values.G) > 0
          ? Number(mappingRow.values.G)
          : derived.groupSize,
        structureName: String(values.A || "").trim(),
        itemName: String(values.B || "").trim(),
        description: String(values.C || "").trim()
      };
    });
    if (!rows.length) throw new Error("模板中没有可匹配的数据行");
    if (new Set(rows.map((row) => row.rowId)).size !== rows.length) {
      throw new Error("模板隐藏映射存在重复ID，请使用新版插件重新下载模板");
    }
    if (mappingHeader.H === "轮播口径" && mappingHeader.I) {
      try {
        rows.carouselPolicy = JSON.parse(mappingHeader.I);
      } catch {
        throw new Error("模板中的轮播数据口径信息已损坏，请重新下载模板");
      }
    }
    return rows;
  };
  globalThis.SycmXlsxExporter = {
    exportXlsx, createXlsxBlob, buildSheet, buildMappingSheet, importTemplate
  };
})();
