// Fixture sintética, sem dados pessoais. Executa o MuPDF WASM real no Node.
import assert from "node:assert/strict";
import * as mupdf from "mupdf";
import { cleanWithEngine } from "./cleaner-wasm.mjs";

const UUIDS = [
  "e52045a3-9084-4630-a198-13994afa179f",
  "6cd4e1ed-32ae-4904-be50-4360e5a527e9",
  "12345678-abcd-abcd-abcd-1234567890ab",
];

function makeFixture(identifier, pageCount, withWatermark = true) {
  const pdf = new mupdf.PDFDocument();
  try {
    const font = pdf.addSimpleFont(new mupdf.Font("Helvetica"), "Latin");
    for (let p = 0; p < pageCount; p++) {
      const fonts = pdf.newDictionary();
      fonts.put("F1", font);
      const resources = pdf.newDictionary();
      resources.put("Font", fonts);
      const pageObject = pdf.addPage([0, 0, 595, 842], 0, resources, "");
      pdf.insertPage(-1, pageObject);

      const parts = [
        pdf.addStream("q\n"),
        pdf.addStream("q\n"),
        pdf.addStream("BT /F1 11 Tf 50 750 Td (BO TESTE PAGINA " + (p + 1) + " AUTENTICACAO " + identifier + ") Tj ET\n"),
        pdf.addStream("Q\n"),
      ];
      if (withWatermark) {
        const mark = !identifier.includes("-") ? "Q\nq\n/Gs1 gs\n" + Array.from({length:70}, (_, j) => "q\n0.52532 0.8509 -0.8509 0.52532 "+(j*7-100)+" 1200 cm\nq\nBT\n/F1 15 Tf\n-982.26 -987.59 Td\n("+identifier+")Tj\nET\nQ\nQ\n").join("")+"Q\n" : "Q\n/gs" + (p + 1) + " gs\n/F1 12 Tf\n" +
          Array.from({ length: 84 }, (_, j) =>
            "BT\n0.5 0.86603 -0.86603 0.5 " +
            (j * 7.3 - 115).toFixed(5) + " " +
            (j * 9.1 - 80).toFixed(5) + " Tm\n(" +
            identifier + ") Tj\nET\n"
          ).join("");
        parts.push(pdf.addStream(mark));
      }
      const array = pdf.newArray();
      for (const item of parts) array.push(item);
      pdf.findPage(p).put("Contents", array);
    }
    const output = pdf.saveToBuffer("compress=yes");
    try { return new Uint8Array(output.asUint8Array()); }
    finally { output.destroy?.(); }
  } finally { pdf.destroy?.(); }
}
function asFile(bytes, name) {
  return {
    name,
    size: bytes.length,
    arrayBuffer: async () => bytes.slice().buffer,
  };
}

for (let i = 0; i < UUIDS.length; i++) {
  const pages = i + 1;
  const input = makeFixture(UUIDS[i], pages);
  const result = await cleanWithEngine(mupdf, asFile(input, "sintetico.pdf"));
  assert.equal(result.pages, pages);
  assert.equal(result.occurrences, pages * 84);
  assert.equal(result.identifier, UUIDS[i]);
  assert.ok(result.output.length > 100);
  console.log("OK: UUID dinâmico", i + 1, pages, "página(s),", result.occurrences, "marcas");
}
let rejected = false;
try {
  const absent = makeFixture(UUIDS[0], 1, false);
  await cleanWithEngine(mupdf, asFile(absent, "sem-marca.pdf"));
} catch (error) {
  rejected = /não reconhecido/i.test(String(error.message));
}
assert.ok(rejected, "PDF sem marca deve ser rejeitado sem modificação");
console.log("OK: documento sem marca rejeitado com segurança");

for (const identifier of ["0123456789","9876543210"]) {
  const result = await cleanWithEngine(mupdf, asFile(makeFixture(identifier,6), "numerico.pdf"));
  assert.equal(result.pages,6);
  assert.equal(result.occurrences,420);
  assert.equal(result.identifier,identifier);
  assert.equal(result.patternType,"NUMERICO");
  console.log("OK: padrão numérico variável, 6 páginas, 420 marcas");
}

for (const identifier of ["4c19732d56", "Z9k4W0q8R2", "AbCdEfGhIj"]) {
  const result = await cleanWithEngine(mupdf, asFile(makeFixture(identifier, 4), "alfanumerico.pdf"));
  assert.equal(result.pages, 4);
  assert.equal(result.occurrences, 280);
  assert.equal(result.identifier, identifier);
  assert.equal(result.patternType, "ALFANUMERICO");
  console.log("OK: padrão alfanumérico variável, 4 páginas, 280 marcas");
}

for (const identifier of ["A12345678", "A1234567890", "A1234_6789"]) {
  await assert.rejects(
    cleanWithEngine(mupdf, asFile(makeFixture(identifier, 1), "formato-incompativel.pdf")),
    /padrão diagonal independente não reconhecido/i,
  );
}
console.log("OK: comprimento incompatível e pontuação rejeitados");
