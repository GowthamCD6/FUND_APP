/**
 * Multi-format export utilities for Corporate Data Export & Audit Utility.
 * Supports: XLSX (true multi-sheet OOXML workbook), CSV (UTF-8 BOM), JSON, HTML, XML, and Print-to-PDF.
 */

// ── Helpers ────────────────────────────────────────────────────────────────

const escapeXml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const escapeHtml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const escapeCsvCell = (val) => {
  if (val === null || val === undefined) return '""';
  const str = String(val);
  return `"${str.replace(/"/g, '""')}"`;
};

const formatCurrency = (val) => {
  const num = Number(val);
  if (!Number.isFinite(num)) return '₹0';
  return `₹${num.toLocaleString('en-IN')}`;
};

export const sanitizeFilename = (name) =>
  String(name || 'export')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60) || 'export';

export const triggerDownload = (content, mimeType, filename) => {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// ── CRC32 & Minimal ZIP (STORE) for True Multi-Sheet XLSX ──────────────────

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

const crc32 = (bytes) => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const concatUint8Arrays = (arrays) => {
  const totalLen = arrays.reduce((sum, arr) => sum + arr.length, 0);
  const out = new Uint8Array(totalLen);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
};

const buildZipBlob = (files) => {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const now = new Date();
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0xf) << 5) | (now.getDate() & 0x1f);

  for (const file of files) {
    const nameBytes = encoder.encode(file.name);
    const dataBytes = typeof file.content === 'string' ? encoder.encode(file.content) : file.content;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local file header (30 bytes + filename)
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true); // version needed
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // STORE (no compression)
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    // Central directory header (46 bytes + filename)
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralDir = concatUint8Arrays(centralParts);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralDir.length, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const fullZip = concatUint8Arrays([...localParts, centralDir, eocd]);
  return new Blob([fullZip], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
};

const colIndexToLetter = (colIdx) => {
  let letter = '';
  let n = colIdx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
};

const sanitizeSheetName = (name, existingSet) => {
  let clean = String(name || 'Sheet')
    .replace(/[\\/*?:[\]]/g, ' ')
    .trim()
    .slice(0, 31) || 'Sheet';

  let candidate = clean;
  let counter = 2;
  while (existingSet.has(candidate.toLowerCase())) {
    const suffix = ` ${counter}`;
    candidate = `${clean.slice(0, 31 - suffix.length)}${suffix}`;
    counter++;
  }
  existingSet.add(candidate.toLowerCase());
  return candidate;
};

const buildWorksheetXml = (headers, rows) => {
  const colWidths = headers.map((h) => Math.max(12, String(h ?? '').length + 4));
  rows.forEach((row) => {
    row.forEach((cell, idx) => {
      if (idx < colWidths.length) {
        const len = String(cell ?? '').length + 3;
        if (len > colWidths[idx]) colWidths[idx] = Math.min(48, len);
      }
    });
  });

  const colsXml = colWidths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const allRows = [headers, ...rows];
  const rowsXml = allRows
    .map((row, rIdx) => {
      const rowNum = rIdx + 1;
      const isHeader = rIdx === 0;
      const cellsXml = row
        .map((val, cIdx) => {
          const ref = `${colIndexToLetter(cIdx)}${rowNum}`;
          if (!isHeader && typeof val === 'number' && Number.isFinite(val)) {
            return `<c r="${ref}" t="n" s="2"><v>${val}</v></c>`;
          }
          const styleAttr = isHeader ? ' s="1"' : ' s="0"';
          return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${escapeXml(val ?? '')}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}"${isHeader ? ' ht="22" customHeight="1"' : ''}>${cellsXml}</row>`;
    })
    .join('');

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml}</sheetData>
</worksheet>`;
};

/**
 * Generates a true multi-sheet .xlsx workbook Blob.
 * @param {Array<{name: string, headers: string[], rows: Array<Array<any>>}>} sheets
 */
export const generateXlsxBlob = (sheets) => {
  const usedNames = new Set();
  const normalizedSheets = sheets.map((s) => ({
    name: sanitizeSheetName(s.name, usedNames),
    headers: s.headers || [],
    rows: s.rows || [],
  }));

  const files = [
    {
      name: '[Content_Types].xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${normalizedSheets
    .map(
      (_, i) =>
        `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
    )
    .join('\n  ')}
</Types>`,
    },
    {
      name: '_rels/.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
    },
    {
      name: 'xl/workbook.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${normalizedSheets
      .map(
        (s, i) => `<sheet name="${escapeXml(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`
      )
      .join('\n    ')}
  </sheets>
</workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${normalizedSheets
    .map(
      (_, i) =>
        `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`
    )
    .join('\n  ')}
  <Relationship Id="rId${normalizedSheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
    },
    {
      name: 'xl/styles.xml',
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="3">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E3A8A"/></patternFill></fill>
  </fills>
  <borders count="1">
    <border><left/><right/><top/><bottom/><diagonal/></border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="3">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
  </cellXfs>
</styleSheet>`,
    },
    ...normalizedSheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: buildWorksheetXml(s.headers, s.rows),
    })),
  ];

  return buildZipBlob(files);
};

// ── Sectioned CSV, XML, HTML & Print-PDF Builders ──────────────────────────

/**
 * Generates UTF-8 BOM CSV for one or multiple titled sections.
 * @param {Array<{title?: string, headers: string[], rows: Array<Array<any>>}>} sections
 */
export const generateCsvContent = (sections) => {
  const lines = [];
  sections.forEach((section, idx) => {
    if (sections.length > 1 && section.title) {
      if (idx > 0) lines.push('');
      lines.push(escapeCsvCell(`=== ${section.title} ===`));
    }
    if (section.headers?.length) {
      lines.push(section.headers.map(escapeCsvCell).join(','));
    }
    (section.rows || []).forEach((row) => {
      lines.push(row.map(escapeCsvCell).join(','));
    });
  });
  return `\uFEFF${lines.join('\r\n')}`;
};

const toXmlTag = (label) => {
  const cleaned = String(label || 'field')
    .trim()
    .replace(/[^a-zA-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) return 'field';
  return /^[0-9]/.test(cleaned) ? `f_${cleaned}` : cleaned;
};

/**
 * Generates clean structured XML from sections or raw JSON structure.
 */
export const generateXmlContent = (rootName, metadata, sections) => {
  const metaXml = Object.entries(metadata || {})
    .map(([k, v]) => `    <${toXmlTag(k)}>${escapeXml(v ?? '')}</${toXmlTag(k)}>`)
    .join('\n');

  const sectionsXml = sections
    .map((sec) => {
      const secTag = toXmlTag(sec.key || sec.title || 'section');
      const itemsXml = (sec.rows || [])
        .map((row) => {
          const fields = (sec.headers || [])
            .map((h, i) => `        <${toXmlTag(h)}>${escapeXml(row[i] ?? '')}</${toXmlTag(h)}>`)
            .join('\n');
          return `      <record>\n${fields}\n      </record>`;
        })
        .join('\n');
      return `    <${secTag} count="${(sec.rows || []).length}">\n${itemsXml}\n    </${secTag}>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<${toXmlTag(rootName)}>
  <metadata>
${metaXml}
  </metadata>
  <datasets>
${sectionsXml}
  </datasets>
</${toXmlTag(rootName)}>`;
};

/**
 * Generates standalone styled HTML report (used for both .html download and Print-to-PDF).
 */
export const generateHtmlReport = ({ title, subtitle, metaCards = [], sections = [], autoPrint = false }) => {
  const metaHtml = metaCards.length
    ? `<div class="kpi-grid">
        ${metaCards
          .map(
            (card) => `<div class="kpi-card">
              <div class="kpi-label">${escapeHtml(card.label)}</div>
              <div class="kpi-val">${escapeHtml(card.value)}</div>
            </div>`
          )
          .join('')}
      </div>`
    : '';

  const sectionsHtml = sections
    .map(
      (sec) => `<section class="report-section">
        <div class="sec-head">
          <h2>${escapeHtml(sec.title)}</h2>
          <span class="sec-count">${(sec.rows || []).length} rows</span>
        </div>
        ${
          (sec.rows || []).length === 0
            ? `<p class="empty-note">No records in this section for the selected filters.</p>`
            : `<div class="table-wrap">
                <table>
                  <thead>
                    <tr>${(sec.headers || []).map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
                  </thead>
                  <tbody>
                    ${(sec.rows || [])
                      .map(
                        (row) =>
                          `<tr>${row.map((cell) => `<td>${escapeHtml(cell ?? '')}</td>`).join('')}</tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
        }
      </section>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #f8fafc;
      margin: 0;
      padding: 28px;
      font-size: 12px;
      line-height: 1.45;
    }
    .report-shell {
      max-width: 1180px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 28px;
    }
    .report-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #1e3a8a;
      padding-bottom: 16px;
      margin-bottom: 20px;
      gap: 16px;
    }
    .brand {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: #2563eb;
      margin-bottom: 4px;
    }
    h1 {
      margin: 0 0 4px;
      font-size: 20px;
      font-weight: 800;
      color: #0f172a;
    }
    .subtitle {
      margin: 0;
      color: #475569;
      font-size: 12px;
    }
    .stamp {
      text-align: right;
      color: #64748b;
      font-size: 11px;
      white-space: nowrap;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(155px, 1fr));
      gap: 10px;
      margin-bottom: 24px;
    }
    .kpi-card {
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
      padding: 10px 12px;
    }
    .kpi-label {
      font-size: 10px;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      margin-bottom: 3px;
    }
    .kpi-val {
      font-size: 14px;
      font-weight: 800;
      color: #0f172a;
    }
    .report-section {
      margin-bottom: 24px;
      page-break-inside: avoid;
    }
    .sec-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    .sec-head h2 {
      margin: 0;
      font-size: 14px;
      font-weight: 800;
      color: #1e293b;
    }
    .sec-count {
      font-size: 11px;
      font-weight: 700;
      color: #2563eb;
      background: #eff6ff;
      padding: 2px 8px;
      border-radius: 999px;
    }
    .table-wrap {
      overflow-x: auto;
      border: 1px solid #e2e8f0;
      border-radius: 8px;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      text-align: left;
      font-size: 11px;
    }
    th {
      background: #1e3a8a;
      color: #ffffff;
      font-weight: 700;
      padding: 8px 10px;
      white-space: nowrap;
    }
    td {
      padding: 7px 10px;
      border-bottom: 1px solid #f1f5f9;
      color: #1e293b;
      vertical-align: top;
    }
    tr:nth-child(even) td {
      background: #f8fafc;
    }
    .empty-note {
      color: #94a3b8;
      font-style: italic;
      margin: 8px 0;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .report-shell { border: none; padding: 0; }
      .report-section { page-break-inside: auto; }
      tr { page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="report-shell">
    <div class="report-header">
      <div>
        <div class="brand">DK Chit Fund • Corporate Audit Dossier</div>
        <h1>${escapeHtml(title)}</h1>
        <p class="subtitle">${escapeHtml(subtitle || '')}</p>
      </div>
      <div class="stamp">
        <div>Generated: ${escapeHtml(new Date().toLocaleString('en-IN'))}</div>
      </div>
    </div>
    ${metaHtml}
    ${sectionsHtml}
  </div>
  ${autoPrint ? '<script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>' : ''}
</body>
</html>`;
};

export const openPrintPdfReport = (reportConfig) => {
  const html = generateHtmlReport({ ...reportConfig, autoPrint: false });
  const win = window.open('', '_blank', 'width=1100,height=800');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => {
      win.print();
    }, 300);
    return;
  }

  // Fallback hidden iframe when popups are blocked
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow?.document;
  if (doc) {
    doc.open();
    doc.write(html);
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1500);
    }, 300);
  }
};

// ── Single-Group Section & Matrix Builders ─────────────────────────────────

export const buildSingleGroupExportPackage = (dossier, options = {}) => {
  const {
    sections: enabledSections = {
      overview: true,
      members: true,
      cycles: true,
      auctions: true,
      payments: true,
      matrix: true,
    },
    paymentStatusFilter = 'all', // 'all' | 'paid' | 'pending' | 'overdue'
    periodFrom = '',
    periodTo = '',
  } = options;

  const { group, settings, summary, members = [], monthlyCycles = [], auctions = [], payments = [] } = dossier;

  const inPeriodRange = (period) => {
    if (!period) return true;
    if (periodFrom && period < periodFrom) return false;
    if (periodTo && period > periodTo) return false;
    return true;
  };

  const filteredCycles = monthlyCycles.filter((c) => inPeriodRange(c.collectionPeriod));
  const filteredAuctions = auctions.filter((a) => inPeriodRange(a.collectionPeriod));
  const filteredPayments = payments.filter((p) => {
    if (!inPeriodRange(p.collectionPeriod)) return false;
    if (paymentStatusFilter !== 'all' && p.status !== paymentStatusFilter) return false;
    return true;
  });

  const exportSections = [];
  const jsonPayload = {
    exportedAt: dossier.exportedAt,
    filtersApplied: { paymentStatusFilter, periodFrom: periodFrom || null, periodTo: periodTo || null },
  };

  if (enabledSections.overview) {
    jsonPayload.group = group;
    jsonPayload.settings = settings;
    jsonPayload.summary = summary;

    exportSections.push({
      key: 'overview',
      sheetName: 'Group Overview',
      title: 'Group Profile, Configuration & Financial Summary',
      headers: ['Attribute', 'Value'],
      rows: [
        ['Group ID', group.id],
        ['Group Name', group.groupName],
        ['Group Code', group.groupCode || '—'],
        ['Status', group.status],
        ['Pool Amount (INR)', group.groupAmount],
        ['Duration (Months)', group.duration],
        ['Base Monthly Installment (INR)', group.baseMonthlyInstallment],
        ['Members Cap', group.totalMembers],
        ['Enrolled Members', summary.enrolledMembers],
        ['Start Date', group.startDate || '—'],
        ['End Date', group.endDate || '—'],
        ['Auction Enabled', settings.auctionEnabled ? 'Yes' : 'No'],
        ['Late Fee Enabled', settings.lateFeeEnabled ? `Yes (₹${settings.lateFeeAmount}, ${settings.graceDays} grace days)` : 'No'],
        ['Recorded Cycles', summary.recordedCycles],
        ['Completed Auctions', summary.completedAuctions],
        ['Total Expected Inflow (INR)', summary.totalExpected],
        ['Total Collected (INR)', summary.totalCollected],
        ['Total Pending (INR)', summary.totalPending],
        ['Total Overdue (INR)', summary.totalOverdue],
        ['Total Penalties (INR)', summary.totalPenalties],
        ['Collection Efficiency (%)', `${summary.collectionEfficiencyPercent}%`],
        ['Total Discounts Distributed (INR)', summary.totalDiscountsDistributed],
        ['Total Commission Earned (INR)', summary.totalCommissionEarned],
        ['Total Auction Payouts (INR)', summary.totalAuctionPayouts],
      ],
    });
  }

  if (enabledSections.members) {
    jsonPayload.members = members;
    exportSections.push({
      key: 'members',
      sheetName: 'Members Roster',
      title: 'Enrolled Subscribers Roster & Balances',
      headers: [
        'User ID',
        'Member Name',
        'Nickname',
        'Phone',
        'Email',
        'Date of Birth',
        'Address',
        'Nominee Name',
        'Nominee Phone',
        'Relationship',
        'Account Status',
        'Joined Group At',
        'Won Auction',
        'Won Periods',
        'Total Prize Taken (INR)',
        'Paid Months',
        'Pending Months',
        'Overdue Months',
        'Total Paid (INR)',
        'Total Outstanding (INR)',
      ],
      rows: members.map((m) => [
        m.userId,
        m.name,
        m.nickname,
        m.phone,
        m.email,
        m.dateOfBirth,
        m.address,
        m.nomineeName,
        m.nomineePhone,
        m.nomineeRelationship,
        m.accountStatus,
        m.joinedGroupAt,
        m.hasWonAuction ? 'Yes' : 'No',
        m.auctionWonPeriods || '—',
        m.totalPrizeTaken,
        m.paidMonthsCount,
        m.pendingMonthsCount,
        m.overdueMonthsCount,
        m.totalPaid,
        m.totalOutstanding,
      ]),
    });
  }

  if (enabledSections.cycles) {
    jsonPayload.monthlyCycles = filteredCycles;
    exportSections.push({
      key: 'cycles',
      sheetName: 'Monthly Cycles',
      title: 'Monthly Cycles, Dividends & Auction Summary',
      headers: [
        'Cycle #',
        'Period',
        'Month',
        'Monthly Amount (INR)',
        'Discount (INR)',
        'Commission (INR)',
        'Dividend Pool (INR)',
        'Dividend/Member (INR)',
        'Net Payable/Member (INR)',
        'Due Date',
        'Auction Winner',
        'Winner Phone',
        'Prize Taken (INR)',
        'Auction Date',
        'Paid Members',
        'Pending Members',
        'Overdue Members',
        'Collected (INR)',
        'Pending (INR)',
        'Status',
        'Notes',
      ],
      rows: filteredCycles.map((c) => [
        c.cycleNumber,
        c.collectionPeriod,
        c.monthName,
        c.monthlyAmount,
        c.discountAmount,
        c.commissionAmount,
        c.dividendPool,
        c.dividendPerMember,
        c.netPayablePerMember,
        c.paymentDueDate,
        c.auctionWinnerName || '—',
        c.auctionWinnerPhone || '—',
        c.auctionAmountTaken,
        c.auctionDate || '—',
        c.paidCount,
        c.pendingCount,
        c.overdueCount,
        c.collectedAmount,
        c.pendingAmount,
        c.detailStatus,
        c.customerNotes || '',
      ]),
    });
  }

  if (enabledSections.auctions) {
    jsonPayload.auctions = filteredAuctions;
    exportSections.push({
      key: 'auctions',
      sheetName: 'Auction History',
      title: 'Auction Winners History',
      headers: [
        'Cycle #',
        'Collection Period',
        'Month',
        'Winner User ID',
        'Winner Name',
        'Winner Phone',
        'Amount Taken (INR)',
        'Auction Date',
        'Auction Type',
      ],
      rows: filteredAuctions.map((a) => [
        a.cycleNumber,
        a.collectionPeriod,
        a.monthName,
        a.winnerUserId,
        a.winnerName,
        a.winnerPhone,
        a.amountTaken,
        a.auctionDate,
        a.auctionType,
      ]),
    });
  }

  if (enabledSections.payments) {
    jsonPayload.payments = filteredPayments;
    exportSections.push({
      key: 'payments',
      sheetName: 'Payment Ledger',
      title: 'Detailed Member Payment Transactions',
      headers: [
        'Collection ID',
        'Period',
        'Month',
        'Member ID',
        'Member Name',
        'Phone',
        'Amount (INR)',
        'Penalty (INR)',
        'Status',
        'Payment Method',
        'Transaction Ref',
        'Receipt Number',
        'Due Date',
        'Paid Date',
        'Platform',
        'Customer Notes',
        'Internal Notes',
      ],
      rows: filteredPayments.map((p) => [
        p.collectionId,
        p.collectionPeriod,
        p.monthName,
        p.userId,
        p.memberName,
        p.memberPhone,
        p.amount,
        p.penaltyAmount,
        p.status.toUpperCase(),
        p.paymentMethod || '—',
        p.transactionReference || '—',
        p.receiptNumber || '—',
        p.dueDate || '—',
        p.paidDate || '—',
        p.sourcePlatform || '—',
        p.customerNotes || '',
        p.internalNotes || '',
      ]),
    });
  }

  if (enabledSections.matrix) {
    const paymentLookup = new Map();
    payments.forEach((p) => {
      paymentLookup.set(`${p.userId}_${p.collectionPeriod}`, p);
    });

    const matrixHeaders = [
      'Member Name',
      'Phone',
      ...filteredCycles.map((c) => c.monthName || c.collectionPeriod),
      'Total Paid (INR)',
      'Total Outstanding (INR)',
    ];

    const matrixRows = members.map((m) => {
      const cells = filteredCycles.map((c) => {
        const p = paymentLookup.get(`${m.userId}_${c.collectionPeriod}`);
        if (!p) return '—';
        if (p.status === 'paid') return `PAID (${formatCurrency(p.amount)})`;
        if (p.status === 'overdue') return `OVERDUE (${formatCurrency(p.amount)})`;
        return `PENDING (${formatCurrency(p.amount)})`;
      });
      return [m.name, m.phone, ...cells, m.totalPaid, m.totalOutstanding];
    });

    jsonPayload.memberPaymentMatrix = {
      periods: filteredCycles.map((c) => ({ period: c.collectionPeriod, monthName: c.monthName })),
      rows: members.map((m) => {
        const cycleStatuses = {};
        filteredCycles.forEach((c) => {
          const p = paymentLookup.get(`${m.userId}_${c.collectionPeriod}`);
          cycleStatuses[c.collectionPeriod] = p ? { status: p.status, amount: p.amount } : null;
        });
        return { userId: m.userId, name: m.name, phone: m.phone, cycles: cycleStatuses };
      }),
    };

    exportSections.push({
      key: 'matrix',
      sheetName: 'Payment Matrix',
      title: 'Member × Month Payment Status Matrix',
      headers: matrixHeaders,
      rows: matrixRows,
    });
  }

  const metaCards = [
    { label: 'Group Name', value: group.groupName },
    { label: 'Pool Value', value: formatCurrency(group.groupAmount) },
    { label: 'Enrolled Members', value: `${summary.enrolledMembers} / ${group.totalMembers}` },
    { label: 'Total Collected', value: formatCurrency(summary.totalCollected) },
    { label: 'Pending + Overdue', value: formatCurrency(summary.totalPending + summary.totalOverdue) },
    { label: 'Collection Rate', value: `${summary.collectionEfficiencyPercent}%` },
  ];

  return {
    exportSections,
    jsonPayload,
    metaCards,
    filteredCycles,
    filteredAuctions,
    filteredPayments,
  };
};

// ── Assemble Complete Group Dossier from Live Existing Admin Endpoints ─────

const toSafeNum = (val, fallback = 0) => {
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
};

const normalizePeriodStr = (val) => {
  if (!val) return '';
  if (typeof val === 'string') {
    const clean = val.split('T')[0];
    const parts = clean.split('-');
    if (parts.length >= 2) {
      return `${parts[0]}-${parts[1].padStart(2, '0')}-01`;
    }
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
};

const formatPeriodMonthName = (periodStr) => {
  if (!periodStr) return '';
  const parts = String(periodStr).split('-').map(Number);
  if (parts.length < 2 || !parts[0] || !parts[1]) return String(periodStr);
  return new Date(parts[0], parts[1] - 1, 1).toLocaleString('en-US', { month: 'long', year: 'numeric' });
};

/**
 * Compiles the full group dossier from existing live endpoints:
 * - groupSummary (from /admin/groups/getGroups)
 * - allUsers (from /admin/users/getAllUsers)
 * - membersData (from /admin/groups/getMembers)
 * - auctionsData (from /admin/groups/getCompletedAuctions)
 * - analyticsData (from /admin/collections/analytics/group-monthly)
 * - reportData (from /admin/reports/group-members)
 */
export const assembleGroupDossier = ({
  groupSummary = {},
  allUsers = [],
  membersList = [],
  auctionsList = [],
  analyticsData = null,
  reportData = null,
}) => {
  const gMeta = analyticsData?.group || reportData?.group || groupSummary || {};
  const groupId = gMeta.id || groupSummary.id;
  const groupName = gMeta.name || gMeta.group_name || groupSummary.group_name || groupSummary.name || 'Chit Group';
  const groupAmount = toSafeNum(gMeta.groupAmount ?? groupSummary.group_amount ?? groupSummary.groupAmount, 0);
  const duration = Math.max(1, toSafeNum(gMeta.duration ?? groupSummary.duration, 20));
  const totalMembers = toSafeNum(gMeta.totalMembers ?? groupSummary.total_members ?? groupSummary.totalMembers, duration);
  const baseMonthlyInstallment = toSafeNum(
    gMeta.baseInstallment ?? gMeta.monthlyAmount ?? groupSummary.monthly_amount,
    Math.round(groupAmount / duration)
  );
  const startDate = (gMeta.startDate || groupSummary.start_date || '').toString().slice(0, 10);
  const endDate = (gMeta.endDate || groupSummary.end_date || '').toString().slice(0, 10);
  const status = gMeta.status || groupSummary.status || 'Active';

  const userDirectoryById = new Map();
  allUsers.forEach((u) => userDirectoryById.set(Number(u.id || u.user_id), u));

  const reportMembersById = new Map();
  (reportData?.members || []).forEach((rm) => reportMembersById.set(Number(rm.id), rm));

  const groupMembersById = new Map();
  membersList.forEach((gm) => groupMembersById.set(Number(gm.userId || gm.id), gm));

  // Merge all known member IDs
  const allMemberIds = new Set([
    ...groupMembersById.keys(),
    ...reportMembersById.keys(),
  ]);

  // Build Auctions list
  const auctions = (auctionsList || []).map((a, idx) => {
    const period = normalizePeriodStr(a.collection_period || a.auction_date);
    return {
      cycleNumber: toSafeNum(a.cycle_month, idx + 1),
      collectionPeriod: period,
      monthName: formatPeriodMonthName(period),
      winnerUserId: a.winner_user_id || '',
      winnerName: a.winner_name || '',
      winnerPhone: a.winner_member_phone || '',
      amountTaken: toSafeNum(a.amount_taken, 0),
      auctionDate: a.auction_date ? String(a.auction_date).slice(0, 10) : '',
      auctionType: a.auction_type || 'recorded',
    };
  });

  const winnerByPeriod = new Map();
  auctions.forEach((a) => {
    if (a.collectionPeriod) winnerByPeriod.set(a.collectionPeriod, a);
  });

  // Collect Payments from analyticsData.months[].subscribers AND reportData.members[].paymentHistory
  const paymentsMap = new Map();

  (analyticsData?.months || []).forEach((m) => {
    const period = normalizePeriodStr(m.period);
    (m.subscribers || []).forEach((s) => {
      const key = `${s.userId}_${period}`;
      paymentsMap.set(key, {
        collectionId: s.id || key,
        collectionPeriod: period,
        monthName: m.monthName || formatPeriodMonthName(period),
        userId: s.userId,
        memberName: s.name || 'Member',
        memberPhone: s.phone || '',
        amount: toSafeNum(s.amount, 0),
        penaltyAmount: 0,
        status: String(s.status || 'pending').toLowerCase(),
        paymentMethod: s.paymentMethod && s.paymentMethod !== 'N/A' ? s.paymentMethod : '',
        transactionReference: '',
        receiptNumber: s.receiptNumber && s.receiptNumber !== 'N/A' ? s.receiptNumber : '',
        dueDate: s.dueDate ? String(s.dueDate).slice(0, 10) : '',
        paidDate: s.paidDate || '',
        sourcePlatform: '',
        customerNotes: '',
        internalNotes: '',
      });
    });
  });

  (reportData?.members || []).forEach((rm) => {
    (rm.paymentHistory || []).forEach((ph) => {
      const period = normalizePeriodStr(ph.collection_period) ||
        (Number.isInteger(ph.year) && Number.isInteger(ph.month)
          ? `${ph.year}-${String(ph.month + 1).padStart(2, '0')}-01`
          : '');
      if (!period) return;
      const key = `${rm.id}_${period}`;
      const existing = paymentsMap.get(key);
      if (existing) {
        if (!existing.customerNotes && ph.notes) existing.customerNotes = ph.notes;
        if (!existing.receiptNumber && ph.receiptNumber) existing.receiptNumber = ph.receiptNumber;
        if (!existing.paidDate && ph.paidDate) existing.paidDate = ph.paidDate;
        if (!existing.dueDate && ph.dueDate) existing.dueDate = ph.dueDate;
      } else {
        paymentsMap.set(key, {
          collectionId: ph.id || `gen_${key}`,
          collectionPeriod: period,
          monthName: ph.monthName || formatPeriodMonthName(period),
          userId: rm.id,
          memberName: rm.name || 'Member',
          memberPhone: rm.phone || '',
          amount: toSafeNum(ph.amount, baseMonthlyInstallment),
          penaltyAmount: 0,
          status: String(ph.status || 'pending').toLowerCase(),
          paymentMethod: '',
          transactionReference: '',
          receiptNumber: ph.receiptNumber || '',
          dueDate: ph.dueDate ? String(ph.dueDate).slice(0, 10) : '',
          paidDate: ph.paidDate || '',
          sourcePlatform: '',
          customerNotes: ph.notes || '',
          internalNotes: '',
        });
      }
    });
  });

  const payments = Array.from(paymentsMap.values()).sort((a, b) => {
    if (a.collectionPeriod !== b.collectionPeriod) {
      return a.collectionPeriod.localeCompare(b.collectionPeriod);
    }
    return a.memberName.localeCompare(b.memberName);
  });

  // Group payments by period & by user
  const paymentsByPeriod = new Map();
  const paymentsByUser = new Map();
  let totalCollected = 0;
  let totalPending = 0;
  let totalOverdue = 0;

  payments.forEach((p) => {
    if (p.status === 'paid') totalCollected += p.amount;
    else if (p.status === 'overdue') totalOverdue += p.amount;
    else totalPending += p.amount;

    if (!paymentsByPeriod.has(p.collectionPeriod)) paymentsByPeriod.set(p.collectionPeriod, []);
    paymentsByPeriod.get(p.collectionPeriod).push(p);

    if (!paymentsByUser.has(Number(p.userId))) paymentsByUser.set(Number(p.userId), []);
    paymentsByUser.get(Number(p.userId)).push(p);
  });

  // Build Monthly Cycles
  const analyticsByPeriod = new Map();
  (analyticsData?.months || []).forEach((m) => {
    const p = normalizePeriodStr(m.period);
    if (p) analyticsByPeriod.set(p, m);
  });

  const periodSet = new Set([
    ...analyticsByPeriod.keys(),
    ...winnerByPeriod.keys(),
    ...paymentsByPeriod.keys(),
  ]);
  const sortedPeriods = Array.from(periodSet).filter(Boolean).sort();

  let totalDiscountsDistributed = 0;
  let totalCommissionEarned = 0;
  let totalAuctionPayouts = 0;

  const monthlyCycles = sortedPeriods.map((period, idx) => {
    const am = analyticsByPeriod.get(period);
    const win = winnerByPeriod.get(period);
    const pList = paymentsByPeriod.get(period) || [];

    const monthlyAmount = toSafeNum(am?.baseInstallment, baseMonthlyInstallment);
    const discountAmount = toSafeNum(am?.discountAmount, 0);
    const commissionAmount = toSafeNum(am?.commissionAmount, 0);
    const dividendPool = toSafeNum(am?.dividendPool, Math.max(0, discountAmount - commissionAmount));
    const dividendPerMember = toSafeNum(
      am?.dividendPerMember,
      totalMembers > 0 ? Math.round(dividendPool / totalMembers) : 0
    );
    const netPayablePerMember = toSafeNum(
      am?.netPayablePerMember,
      Math.max(0, monthlyAmount - dividendPerMember)
    );

    totalDiscountsDistributed += discountAmount;
    totalCommissionEarned += commissionAmount;
    if (win) totalAuctionPayouts += win.amountTaken;

    let paidCount = 0;
    let pendingCount = 0;
    let overdueCount = 0;
    let collectedAmount = 0;
    let pendingAmount = 0;

    pList.forEach((p) => {
      if (p.status === 'paid') {
        paidCount += 1;
        collectedAmount += p.amount;
      } else if (p.status === 'overdue') {
        overdueCount += 1;
        pendingAmount += p.amount;
      } else {
        pendingCount += 1;
        pendingAmount += p.amount;
      }
    });

    return {
      cycleNumber: idx + 1,
      collectionPeriod: period,
      monthName: am?.monthName || formatPeriodMonthName(period),
      monthlyAmount,
      discountAmount,
      commissionAmount,
      dividendPool,
      dividendPerMember,
      netPayablePerMember,
      paymentDueDate: pList.find((p) => p.dueDate)?.dueDate || '',
      detailStatus: am?.status || (pList.length > 0 ? 'active' : 'scheduled'),
      isLocked: false,
      customerNotes: '',
      internalNotes: '',
      auctionWinnerName: win?.winnerName || '',
      auctionWinnerPhone: win?.winnerPhone || '',
      auctionAmountTaken: win?.amountTaken || 0,
      auctionDate: win?.auctionDate || '',
      paidCount,
      pendingCount,
      overdueCount,
      collectedAmount,
      pendingAmount,
    };
  });

  // Build Members Roster
  const members = Array.from(allMemberIds)
    .map((userId) => {
      const gm = groupMembersById.get(userId) || {};
      const rm = reportMembersById.get(userId) || {};
      const ud = userDirectoryById.get(userId) || {};
      const uPayments = paymentsByUser.get(userId) || [];

      const phone = gm.phone || rm.phone || ud.phone || '';
      const name = gm.name || rm.name || ud.name || 'Member';
      const userWins = auctions.filter(
        (a) =>
          (a.winnerUserId && Number(a.winnerUserId) === Number(userId)) ||
          (a.winnerPhone && phone && String(a.winnerPhone).trim() === String(phone).trim())
      );

      const hasWonAuction = Boolean(gm.hasWonAuction || rm.hasWonAuction || userWins.length > 0);
      const totalPrizeTaken =
        userWins.length > 0
          ? userWins.reduce((s, w) => s + w.amountTaken, 0)
          : toSafeNum(gm.amountTaken ?? rm.auctionPrize?.amountTaken, 0);

      let paidMonthsCount = 0;
      let pendingMonthsCount = 0;
      let overdueMonthsCount = 0;
      let totalPaid = 0;
      let totalOutstanding = 0;

      uPayments.forEach((p) => {
        if (p.status === 'paid') {
          paidMonthsCount += 1;
          totalPaid += p.amount;
        } else if (p.status === 'overdue') {
          overdueMonthsCount += 1;
          totalOutstanding += p.amount;
        } else {
          pendingMonthsCount += 1;
          totalOutstanding += p.amount;
        }
      });

      return {
        userId,
        name,
        nickname: ud.nickname || ud.nick_name || '',
        phone,
        email: ud.email || ud.mail || '',
        dateOfBirth: ud.dateOfBirth && ud.dateOfBirth !== 'N/A' ? ud.dateOfBirth : '',
        address: '',
        nomineeName: '',
        nomineePhone: '',
        nomineeRelationship: '',
        accountStatus: ud.is_active === 0 || ud.isActive === 0 ? 'Blocked' : 'Active',
        joinedGroupAt: ud.joinedDate && ud.joinedDate !== 'N/A' ? ud.joinedDate : '',
        hasWonAuction,
        wonAuctionCount: userWins.length || (hasWonAuction ? 1 : 0),
        auctionWonPeriods: userWins.map((w) => w.monthName).filter(Boolean).join('; '),
        totalPrizeTaken,
        lastAuctionDate: userWins[userWins.length - 1]?.auctionDate || gm.auctionDate || '',
        paidMonthsCount,
        pendingMonthsCount,
        overdueMonthsCount,
        totalPaid,
        totalOutstanding,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const totalExpected = totalCollected + totalPending + totalOverdue;
  const collectionEfficiencyPercent =
    totalExpected > 0 ? Math.round((totalCollected / totalExpected) * 1000) / 10 : 0;

  return {
    exportedAt: new Date().toISOString(),
    group: {
      id: groupId,
      groupName,
      groupCode: gMeta.code && !String(gMeta.code).includes('==') ? gMeta.code : '',
      status,
      groupAmount,
      duration,
      totalMembers,
      currentMembers: members.length || toSafeNum(gMeta.currentMembers, 0),
      baseMonthlyInstallment,
      startDate,
      endDate,
    },
    settings: {
      lateFeeEnabled: false,
      lateFeeAmount: 0,
      graceDays: 0,
      maxMembers: totalMembers,
      auctionEnabled: true,
    },
    summary: {
      enrolledMembers: members.length,
      completedAuctions: auctions.length,
      recordedCycles: monthlyCycles.length,
      recordedPaymentRows: payments.length,
      totalExpected,
      totalCollected,
      totalPending,
      totalOverdue,
      totalPenalties: 0,
      collectionEfficiencyPercent,
      totalDiscountsDistributed,
      totalCommissionEarned,
      totalAuctionPayouts,
    },
    members,
    monthlyCycles,
    auctions,
    payments,
  };
};
