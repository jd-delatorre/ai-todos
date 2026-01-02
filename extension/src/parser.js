// src/parser.js

export function parseTasksFromText(text) {
  const lines = (text || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const tasks = [];

  for (const line of lines) {
    // numbered: "1. Do thing" / "1) Do thing"
    let m = line.match(/^\d+[\.\)]\s+(.*)$/);
    if (m) {
      tasks.push(cleanTask(m[1]));
      continue;
    }

    // bullets: "- Do thing" / "* Do thing" / "• Do thing"
    m = line.match(/^[-*•]\s+(.*)$/);
    if (m) {
      tasks.push(cleanTask(m[1]));
      continue;
    }

    // checkbox style: "[ ] Do thing" / "- [ ] Do thing"
    m = line.match(/^\s*(?:-?\s*)\[\s*\]\s+(.*)$/);
    if (m) {
      tasks.push(cleanTask(m[1]));
      continue;
    }
  }

  // fallback: if nothing detected, create 3–8 “sentence tasks” from paragraphs (MVP-ish)
  if (tasks.length === 0) {
    const paras = (text || "")
      .split("\n\n")
      .map((p) => p.replace(/\s+/g, " ").trim())
      .filter((p) => p.length > 20);

    for (const p of paras.slice(0, 8)) {
      tasks.push(truncate(cleanTask(p), 120));
    }
  }

  // Deduplicate + limit
  const seen = new Set();
  const unique = [];
  for (const t of tasks) {
    const key = t.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(t);
    }
  }

  return unique.slice(0, 60);
}

function cleanTask(s) {
  return (s || "")
    .replace(/^[:\-–—]+\s*/, "")
    .replace(/\s+$/, "")
    .trim();
}

function truncate(s, max) {
  return s.length > max ? s.slice(0, max - 1).trim() + "…" : s;
}
