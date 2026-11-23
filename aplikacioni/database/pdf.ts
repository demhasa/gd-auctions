/**
 * Minimal one-page PDF writer (Helvetica, WinAnsi) used to create the sample documents of the
 * demo listings. Produces a valid PDF 1.4 file without any dependency.
 */
function escapePdf(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** Encodes to Latin-1 bytes so German umlauts render with WinAnsiEncoding. */
function latin1(text: string): Buffer {
  return Buffer.from(text.replace(/[^\x00-\xff]/g, "?"), "latin1");
}

export function makePdf(title: string, lines: string[], footer = "GD Auctions · demonstration document · not a real report"): Buffer {
  const content: string[] = [];
  content.push("BT /F2 18 Tf 56 780 Td (" + escapePdf(title) + ") Tj ET");
  content.push("0.95 0.78 0 rg 56 768 120 3 re f 0 0 0 rg");
  let y = 740;
  for (const line of lines) {
    const isHeading = line.startsWith("# ");
    const text = isHeading ? line.slice(2) : line;
    content.push(`BT /${isHeading ? "F2" : "F1"} ${isHeading ? 12 : 10} Tf 56 ${y} Td (${escapePdf(text)}) Tj ET`);
    y -= isHeading ? 20 : 15;
    if (y < 80) break;
  }
  content.push(`BT /F1 8 Tf 56 40 Td (${escapePdf(footer)}) Tj ET`);
  const stream = latin1(content.join("\n"));

  const objects: Buffer[] = [
    latin1("<< /Type /Catalog /Pages 2 0 R >>"),
    latin1("<< /Type /Pages /Kids [3 0 R] /Count 1 >>"),
    latin1(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    ),
    latin1("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"),
    latin1("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>"),
    Buffer.concat([latin1(`<< /Length ${stream.length} >>\nstream\n`), stream, latin1("\nendstream")]),
  ];
  const parts: Buffer[] = [latin1("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")];
  const offsets: number[] = [];
  let pos = parts[0].length;
  objects.forEach((obj, i) => {
    offsets.push(pos);
    const chunk = Buffer.concat([latin1(`${i + 1} 0 obj\n`), obj, latin1("\nendobj\n")]);
    parts.push(chunk);
    pos += chunk.length;
  });
  const xref = [`xref\n0 ${objects.length + 1}\n`, "0000000000 65535 f \n", ...offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`)].join("");
  parts.push(latin1(xref));
  parts.push(latin1(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${pos}\n%%EOF\n`));
  return Buffer.concat(parts);
}
