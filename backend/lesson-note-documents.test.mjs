import test from "node:test";
import assert from "node:assert/strict";
import JSZip from "jszip";
import { extractLessonNoteText, readableLessonNoteContent, validateLessonNoteAttachment } from "./lesson-note-documents.mjs";

const file = (name, contents) => ({ name, mimeType: "application/octet-stream", dataBase64: Buffer.from(contents).toString("base64") });
const office = async (name, entries) => {
  const zip = new JSZip();
  for (const [path, contents] of Object.entries(entries)) zip.file(path, contents);
  return { name, dataBase64: await zip.generateAsync({ type: "base64", compression: "DEFLATE" }) };
};

test("plain text and DOCX import actual lesson text", async () => {
  assert.equal((await extractLessonNoteText(file("lesson.TXT", "A lesson\nSecond line"))).content, "A lesson\nSecond line");
  const doc = await office("lesson.docx", { "word/document.xml": "<w:p><w:r><w:t>Plants &amp; light</w:t></w:r><w:r><w:br/><w:t>Part &#50;</w:t></w:r></w:p>" });
  assert.equal((await extractLessonNoteText(doc)).content, "Plants & light\nPart 2");
});

test("PPTX extracts slides in numeric order and infers the registered type", async () => {
  const ppt = await office("lesson.pptx", {
    "ppt/slides/slide10.xml": "<a:p><a:r><a:t>Second &#x3B1;</a:t></a:r></a:p>",
    "ppt/slides/slide2.xml": "<a:p><a:r><a:t>First</a:t></a:r></a:p>",
  });
  assert.match(validateLessonNoteAttachment(ppt).mimeType, /presentationml/);
  assert.equal((await extractLessonNoteText(ppt)).content, "Slide 1\nFirst\n\nSlide 2\nSecond α");
});

test("PPTX follows reordered slides in the presentation manifest", async () => {
  const ppt = await office("reordered.pptx", {
    "ppt/presentation.xml": '<p:sldIdLst><p:sldId id="257" r:id="rId2"/><p:sldId id="256" r:id="rId1"/></p:sldIdLst>',
    "ppt/_rels/presentation.xml.rels": '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>',
    "ppt/slides/slide1.xml": "<a:p><a:r><a:t>Second</a:t></a:r></a:p>",
    "ppt/slides/slide2.xml": "<a:p><a:r><a:t>First</a:t></a:r></a:p>",
  });
  assert.equal((await extractLessonNoteText(ppt)).content, "Slide 1\nFirst\n\nSlide 2\nSecond");
});

test("PDF delegates transcription and rejects invalid or empty inputs", async () => {
  const valid = file("lesson.pdf", "%PDF-1.7\n");
  assert.equal((await extractLessonNoteText(valid, async (attachment) => {
    assert.equal(attachment, valid);
    return "Readable PDF text";
  })).content, "Readable PDF text");
  await assert.rejects(extractLessonNoteText(valid, async () => ""), /No readable text/);
  await assert.rejects(extractLessonNoteText(file("lesson.pdf", "not a PDF")), /not a valid PDF/);
  await assert.rejects(extractLessonNoteText(file("lesson.doc", "legacy")), /legacy Word/);
  assert.equal(readableLessonNoteContent("Attached lesson note: lesson.pdf"), "");
  assert.equal(readableLessonNoteContent("Text from the lesson"), "Text from the lesson");
});

test("import reports truncation at the editor's text limit", async () => {
  const result = await extractLessonNoteText(file("lesson.txt", "x".repeat(50001)));
  assert.equal(result.content.length, 50000);
  assert.equal(result.truncated, true);
});
