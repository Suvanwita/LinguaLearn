import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";
import * as pdfjsLegacy from "pdfjs-dist/legacy/build/pdf.mjs";

const compiled = await build({
  entryPoints: ["src/services/pdfExtractor.ts"],
  bundle: true,
  format: "esm",
  write: false,
});

const pdfMod = await import(
  `data:text/javascript;base64,${Buffer.from(compiled.outputFiles[0].text).toString("base64")}`
);

function escapePdfString(text) {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/**
 * Build a minimal valid PDF 1.4 document with Helvetica (/F1) and Courier (/F2).
 */
function buildTestPdfBytes(pageStreams, title = "LinguaLearn Test PDF") {
  const objects = [];
  const pageCount = pageStreams.length;
  const pageObjectIds = [];
  const contentObjectIds = [];

  // 1: Catalog, 2: Pages, 3: F1 Helvetica, 4: F2 Courier, 5: Info
  let nextId = 6;
  for (let i = 0; i < pageCount; i += 1) {
    pageObjectIds.push(nextId++);
    contentObjectIds.push(nextId++);
  }

  objects.push({ id: 1, body: "<< /Type /Catalog /Pages 2 0 R >>" });
  objects.push({
    id: 2,
    body: `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageCount} >>`,
  });
  objects.push({
    id: 3,
    body: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  });
  objects.push({
    id: 4,
    body: "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
  });
  objects.push({
    id: 5,
    body: `<< /Title (${escapePdfString(title)}) >>`,
  });

  for (let i = 0; i < pageCount; i += 1) {
    const stream = pageStreams[i];
    const pageId = pageObjectIds[i];
    const contentId = contentObjectIds[i];
    objects.push({
      id: pageId,
      body: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
    });
    objects.push({
      id: contentId,
      body: `<< /Length ${Buffer.byteLength(stream, "utf8")} >>\nstream\n${stream}\nendstream`,
    });
  }

  objects.sort((a, b) => a.id - b.id);

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets[obj.id] = Buffer.byteLength(pdf, "utf8");
    pdf += `${obj.id} 0 obj\n${obj.body}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += "0000000000 65535 f \n";
  for (const obj of objects) {
    pdf += `${String(offsets[obj.id]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return new Uint8Array(Buffer.from(pdf, "utf8"));
}

test("detects valid PDF magic signature and PDF URLs", () => {
  assert.equal(pdfMod.isPdfSignature(new Uint8Array(Buffer.from("%PDF-1.7\n"))), true);
  assert.equal(pdfMod.isPdfSignature(new Uint8Array(Buffer.from("<html>hi</html>"))), false);
  assert.equal(pdfMod.isPdfUrl("https://arxiv.org/pdf/2401.00001.pdf"), true);
  assert.equal(pdfMod.isPdfUrl("javascript:alert(1)"), false);
  assert.equal(pdfMod.isPdfUrl("https://example.com/article.html"), false);
});

test("extracts multi-page text PDF preserving page numbers, headings, math, and code", async () => {
  const page1 = [
    "BT /F1 18 Tf 72 720 Td (Energy Conservation) Tj ET",
    "BT /F1 12 Tf 72 680 Td (Kinetic energy depends on mass and velocity in classical mechanics.) Tj ET",
    "BT /F1 12 Tf 72 640 Td (E = (1/2) * m * v^2 + m * g * h) Tj ET",
  ].join("\n");

  const page2 = [
    "BT /F1 16 Tf 72 720 Td (Python Implementation) Tj ET",
    "BT /F2 11 Tf 72 680 Td (def kinetic_energy(mass, velocity):) Tj ET",
    "BT /F2 11 Tf 88 662 Td (return 0.5 * mass * (velocity ** 2)) Tj ET",
  ].join("\n");

  const bytes = buildTestPdfBytes([page1, page2], "Physics & Code Notes");
  const result = await pdfMod.extractPdfFromBytes(bytes, {
    fileName: "physics-notes.pdf",
    disableWorker: true,
    pdfjsModule: pdfjsLegacy,
  });

  assert.equal(result.title, "Physics & Code Notes");
  assert.equal(result.isScannedLikely, false);
  assert.equal(result.ocrRequired, false);
  assert.equal(result.stats.totalPages, 2);
  assert.equal(result.pages[0].pageNumber, 1);
  assert.equal(result.pages[1].pageNumber, 2);
  assert.equal(result.pages[0].containsMath, true);
  assert.equal(result.pages[0].text.includes("E = (1/2) * m * v^2 + m * g * h"), true);
  assert.equal(result.pages[1].containsCode, true);
  assert.equal(result.pages[1].text.includes("def kinetic_energy(mass, velocity):"), true);
  assert.equal(result.chunks.length >= 1, true);
  assert.equal(result.chunks[0].pageStart, 1);
});

test("handles scanned or image-only PDFs gracefully with OCR-not-supported notice", async () => {
  const emptyContentStream = "";
  const bytes = buildTestPdfBytes([emptyContentStream, emptyContentStream], "Scanned Textbook");

  const result = await pdfMod.extractPdfFromBytes(bytes, {
    fileName: "scanned.pdf",
    disableWorker: true,
    pdfjsModule: pdfjsLegacy,
  });

  assert.equal(result.stats.totalPages, 2);
  assert.equal(result.isScannedLikely, true);
  assert.equal(result.ocrRequired, true);
  assert.equal(result.chunks.length, 0);
  assert.match(result.notice, /OCR is not supported in the MVP/i);
});

test("reconstructs top-to-bottom and left-to-right reading order without corrupting math", () => {
  const unorderedTokens = [
    { str: "c^2", x: 145, y: 650, width: 18, fontSize: 12, fontFamily: "Helvetica" },
    { str: "Second paragraph line.", x: 72, y: 610, width: 120, fontSize: 12, fontFamily: "Helvetica" },
    { str: "E =", x: 72, y: 650, width: 20, fontSize: 12, fontFamily: "Helvetica" },
    { str: "m *", x: 100, y: 650, width: 22, fontSize: 12, fontFamily: "Helvetica" },
    { str: "Introduction", x: 72, y: 710, width: 90, fontSize: 18, fontFamily: "Helvetica" },
  ];

  const pageData = pdfMod.buildPdfPageData(1, unorderedTokens);
  assert.equal(pageData.blocks[0].type, "heading");
  assert.equal(pageData.blocks[0].text, "Introduction");
  assert.equal(pageData.blocks[1].text, "E = m * c^2");
  assert.equal(pageData.blocks[1].containsMath, true);
  assert.equal(pageData.blocks[2].text, "Second paragraph line.");
});
