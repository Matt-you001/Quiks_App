import JSZip from "jszip";
import { Readable } from "node:stream";

const formats = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain",
};
const maxBytes = 5 * 1024 * 1024;
const maxText = 50000;
const badDocument = (message) => Object.assign(new Error(message), { statusCode: 400 });

export function validateLessonNoteAttachment(attachment) {
  const extension = String(attachment?.name ?? "").split(".").pop().toLowerCase();
  const mimeType = Object.hasOwn(formats, extension) ? formats[extension] : null;
  if (!mimeType) throw badDocument("Choose a PDF, Word (.docx or .doc), PowerPoint (.pptx), or text file.");
  const encoded = attachment?.dataBase64;
  if (typeof encoded !== "string" || !encoded.length) throw badDocument("This attachment is empty.");
  if (encoded.length > Math.ceil(maxBytes / 3) * 4 || Buffer.byteLength(encoded, "base64") > maxBytes) {
    throw badDocument("The lesson-note attachment must be 5 MB or smaller.");
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 === 1) {
    throw badDocument("The lesson-note attachment could not be read.");
  }
  return { extension, mimeType };
}

export function readableLessonNoteContent(content) {
  const text = String(content ?? "").trim();
  return /^Attached lesson note:[^\r\n]*$/i.test(text) ? "" : text;
}

function decodeXml(text) {
  const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  return text.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (match, entity) => {
    if (Object.hasOwn(entities, entity)) return entities[entity];
    if (!entity.startsWith("#")) return match;
    const hex = entity[1]?.toLowerCase() === "x";
    const code = Number.parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff) ? String.fromCodePoint(code) : "";
  });
}

async function readXml(file) {
  if (!file) return "";
  const chunks = [];
  let size = 0;
  for await (const chunk of new Readable().wrap(file.nodeStream("nodebuffer"))) {
    size += chunk.length;
    if (size > 2_000_000) throw badDocument("This document is too complex to import. Try splitting it or paste the lesson text.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

async function slidePaths(zip) {
  const available = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const presentation = await readXml(zip.file("ppt/presentation.xml"));
  const relations = await readXml(zip.file("ppt/_rels/presentation.xml.rels"));
  const attr = (tag, name) => tag.match(new RegExp(`\\s${name}=["']([^"']+)["']`))?.[1];
  const pathsById = new Map(Array.from(relations.matchAll(/<Relationship\s[^>]+>/g), ([tag]) => {
    const target = attr(tag, "Target");
    return [attr(tag, "Id"), target?.startsWith("/") ? target.slice(1) : `ppt/${target}`];
  }));
  const ordered = Array.from(presentation.matchAll(/<p:sldId\s[^>]+>/g), ([tag]) => pathsById.get(attr(tag, "r:id")))
    .filter((path) => available.includes(path));
  return ordered.length ? ordered : available;
}

function paragraphs(xml, prefix) {
  return Array.from(xml.matchAll(new RegExp(`<${prefix}:p(?:\\s[^>]*)?>[\\s\\S]*?</${prefix}:p>`, "g")), ([paragraph]) =>
    Array.from(paragraph.matchAll(new RegExp(`<${prefix}:(?:t(?:\\s[^>]*)?>([\\s\\S]*?)</${prefix}:t>|(?:br|tab)\\b[^>]*/>)`, "g")),
      ([tag, text]) => text === undefined ? (tag.includes(":tab") ? "\t" : "\n") : decodeXml(text)).join("").trim()
  ).filter(Boolean).join("\n");
}

export async function extractLessonNoteText(attachment, readPdf) {
  const { extension } = validateLessonNoteAttachment(attachment);
  let text = "";
  if (extension === "doc") {
    throw badDocument("To read a legacy Word (.doc) file in Quiks, save it as .docx or PDF and upload it again, or paste the text.");
  }
  if (extension === "pdf") {
    const header = Buffer.from(attachment.dataBase64.slice(0, 1368), "base64");
    if (!header.includes("%PDF-")) throw badDocument("This file is not a valid PDF.");
    text = await readPdf(attachment);
  } else if (extension === "txt") {
    const bytes = Buffer.from(attachment.dataBase64, "base64");
    const encoding = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
    try { text = new TextDecoder(encoding, { fatal: true }).decode(bytes); }
    catch { throw badDocument("This text file could not be decoded. Save it as UTF-8 and try again."); }
  } else {
    try {
      const zip = await JSZip.loadAsync(attachment.dataBase64, { base64: true });
      if (extension === "docx") {
        text = paragraphs(await readXml(zip.file("word/document.xml")), "w");
      } else {
        const slides = await slidePaths(zip);
        if (slides.length > 150) throw badDocument("Split PowerPoint files with more than 150 slides before importing.");
        const sections = [];
        for (const [index, path] of slides.entries()) {
          const content = paragraphs(await readXml(zip.file(path)), "a");
          if (content) sections.push(`Slide ${index + 1}\n${content}`);
          if (sections.join("\n\n").length > maxText) break;
        }
        text = sections.join("\n\n");
      }
    } catch (error) {
      if (error.statusCode) throw error;
      throw badDocument("This Office file could not be read. Open it in Word or PowerPoint and save a new copy, or export it as PDF.");
    }
  }
  text = String(text ?? "").replace(/\u0000/g, "").trim();
  if (!text) throw badDocument("No readable text was found. Try a clearer PDF or paste the lesson content into the editor.");
  return { content: text.slice(0, maxText), truncated: text.length > maxText };
}
