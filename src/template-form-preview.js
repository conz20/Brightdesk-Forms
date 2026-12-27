"use strict";

// The preview of an imported Word template shows the questions Forms finds in it, with their choices,
// using the same reader as "Form from a Word file".

const { read } = require("./forms-word");

const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (ch) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        ch
      ],
  );

function formPreview(opened) {
  let made;
  try {
    made = read(String(opened?.html || ""));
  } catch {
    // A file without questions cannot become a form; the preview says so instead of failing.
    made = { title: String(opened?.title || "Template"), questions: [] };
  }
  const questions = made.questions.filter(
    (question) => question.type !== "section",
  );
  const cards = made.questions
    .slice(0, 30)
    .map((question) => {
      if (question.type === "section")
        return `<h3 style="margin:18px 0 6px">${escape(question.label)}</h3>`;
      const choices = (question.options || [])
        .slice(0, 12)
        .map((option) => `<div style="color:#444">○ ${escape(option)}</div>`)
        .join("");
      return `<div style="border:1px solid #ddd;border-radius:8px;padding:10px 12px;margin:8px 0"><b>${escape(question.label)}</b>${choices}</div>`;
    })
    .join("");
  const importWarnings = [...(opened?.warnings || [])];
  if (!questions.length)
    importWarnings.push(
      "No questions were found in this file. Forms looks for numbered or bulleted lines ending in a question mark, with their choices below them.",
    );
  return {
    html: `<div style="font-family:sans-serif;padding:16px"><h2 style="margin-top:0">${escape(made.title)}</h2>${cards}</div>`,
    importWarnings,
  };
}

module.exports = { formPreview };
