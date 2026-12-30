import { convert } from "html-to-text";

export function htmlToPlainText(html: string) {
  return convert(html, {
    wordwrap: false,
    selectors: [
      { selector: "img", format: "skip" },
      { selector: "a", options: { ignoreHref: true } },
      { selector: "style", format: "skip" },
      { selector: "script", format: "skip" },
    ],
  });
}

export function normalizeExtractedText(text: string) {
  return text
    .replace(/\[https?:\/\/[^\]]+\]/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/\u0000/g, "-")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/[\u00a0\u00ad\u034f\u2000-\u200d\u202f\u205f\u2060\ufeff]/g, " ")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
