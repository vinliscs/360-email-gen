// email.js — templates and per-assessor email generation

import { relSort } from "./model.js";

export const defaultSettings = {
  org: "",
  deadline: "",
  signature: "",
  subject: "360° Assessment – Action Required ({officer_count} form{plural})",
  body: `Dear {assessor_name},

*Warmest greetings from the Leadership Institute of Sarawak Civil Service (LISCS).*

The Leadership Institute of Sarawak Civil Service (The Institute) is currently undertaking the **State Readiness Profiling Exercise (SRPE): Department of the Premier of Sarawak (Phase 1 - Cohort 1)**.

The initiative aims to assess and enhance the competency levels of officers within the Sarawak Civil Service (SCS), supporting continuous professional development and talent readiness.

As part of this initiative, the **360-Degree Readiness Profiling Evaluation** is being conducted to gather comprehensive, multi-source feedback on the competencies of selected officers through self-evaluation and evaluations by their respective supervisors, peers and subordinates, where applicable.


**1. Assigned Evaluations**

We kindly seek your cooperation in completing **ALL** evaluation(s) assigned to you, as detailed below:

{assignments}

**[red]Submission deadline:[/red] Wednesday, 30 December 2026, at 11:59 PM.**

Kindly complete and submit the evaluation form for each assignment listed above. Before proceeding, please ensure that you have selected the correct link for each officer and evaluation role.


**2. Enquiries and Assistance**

Should you require any clarification or encounter technical difficulties in assessing or completing the evaluatoin forms, please contact the SRPE Secretariat:
 
- **Cik Nurhamizah** - 019-467 9745 / hamizah@leadinstitute.com.my
- **Pn. Erna Eleanor** - 018-986 3038 / erna94@leadinstitute.com.my
 
We greatly appreciate your time, cooperation and valuable contribution towards the successful implementation of this exercise and the continuous professional development of the Sarawak Civil Service.

Thank you.
 
 
Best regards,

**SRPE Secretariat**
Data and Analytics Department
Leadership Institute of Sarawak Civil Service
`,
};

export const SAMPLE_CSV = `Officer Name,Officer Email,Officer Grade,Peer,Peer Email,Subordinate,Subordinate Email,Supervisor,Supervisor Email
Sarah Tan,sarah.tan@org.com,Grade A,Marcus Lee,marcus.lee@org.com,Tan Wei Ling,weiling.tan@org.com,Alex Chong (CEO),alex.chong@org.com
Marcus Lee,marcus.lee@org.com,Grade A,Sarah Tan,sarah.tan@org.com,Raj Kumar,raj.kumar@org.com,Alex Chong (CEO),alex.chong@org.com
Priya Nair,priya.nair@org.com,Grade B,David Wong,david.wong@org.com,Nurul Huda,nurul.huda@org.com,Michelle Ong (COO),michelle.ong@org.com
David Wong,david.wong@org.com,Grade B,Priya Nair,priya.nair@org.com,Faridah Osman,faridah.osman@org.com,Michelle Ong (COO),michelle.ong@org.com
James Lim,james.lim@org.com,Grade C,Aisha Rahman,aisha.rahman@org.com,Lim Chee Keong,cheekeong.lim@org.com,Alex Chong (CEO),alex.chong@org.com
Aisha Rahman,aisha.rahman@org.com,Grade C,James Lim,james.lim@org.com,Grace Lee,grace.lee@org.com,Michelle Ong (COO),michelle.ong@org.com`;

const fill = (tpl, vars) => tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? `{${k}}`);

const htmlEscape = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ----------------------------------------------------------------
   Minimal rich text for the email body template.
   Supported inline markup (after escaping, so it is injection-safe):
     **bold**  __underline__  *italic*  `code`
     [red]…[/red]  [yellow]…[/yellow]  [green]…[/green]  [blue]…[/blue]
       -> <span style="color:…"> (fixed palette; colours cannot span
          paragraphs and are stripped from the plain-text version)
   Block markup (line-based):
     - item / * item      -> bullet list (<ul><li>…)
     1. item / 2. item    -> numbered list (<ol><li>…)
   Consecutive list lines collapse into a single list; anything else
   stays a paragraph. Plain bodies without any markup render exactly
   as before (<p> per blank-line-separated block, single \n -> <br>).
---------------------------------------------------------------- */

const INLINE_RE = /(\*\*|__|\*|`)([\s\S]+?)\1/g;

// Named text colours. Yellow is a readable amber — pure #ffff00 is
// illegible on the white email background.
export const COLORS = { red: "#dc2626", yellow: "#ca8a04", green: "#16a34a", blue: "#2563eb" };
const COLOR_RE = new RegExp(`\\[(${Object.keys(COLORS).join("|")})\\]([\\s\\S]+?)\\[/\\1\\]`, "g");

// Plain-text outputs (mailto, Body column, .txt) cannot show colour —
// strip the markers and keep just the text.
export const stripColor = (s = "") => String(s).replace(COLOR_RE, "$2");

export function richTextToHtml(text = "") {
  const escInline = (s) =>
    htmlEscape(s)
      .replace(COLOR_RE, (m, name, inner) => `<span style="color:${COLORS[name]};">${inner}</span>`)
      .replace(INLINE_RE, (m, tag, inner) => {
        if (tag === "**") return `<strong>${inner}</strong>`;
        if (tag === "__") return `<u>${inner}</u>`;
        if (tag === "*") return `<em>${inner}</em>`;
        return `<code>${inner}</code>`;
      });

  const P_STYLE = 'style="margin:0 0 12px;font-family:Arial,sans-serif;font-size:14px;color:#1f2937;"';
  const LI_STYLE = 'style="font-family:Arial,sans-serif;font-size:14px;color:#1f2937;"';
  const UL_STYLE = 'style="margin:0 0 12px;padding-left:22px;font-family:Arial,sans-serif;font-size:14px;color:#1f2937;"';

  const blocks = String(text).split(/\n{2,}/);
  const out = [];
  let list = null; // { tag: "ul" | "ol", items: [] }
  const closeList = () => {
    if (list) {
      out.push(`<${list.tag} ${UL_STYLE}>${list.items.map((li) => `<li ${LI_STYLE}>${escInline(li)}</li>`).join("")}</${list.tag}>`);
      list = null;
    }
  };
  const BULLET_RE = /^\s*(?:[-*•]|\d+[.)])\s+(.*)$/;

  for (const raw of blocks) {
    const block = raw.trim();
    if (!block) continue;
    const lines = block.split("\n");
    const first = BULLET_RE.exec(lines[0].trim());
    if (first && lines.every((l) => BULLET_RE.test(l.trim()))) {
      const ordered = /^\d/.test(first[0].trim());
      if (!list || (ordered ? list.tag !== "ol" : list.tag !== "ul")) closeList();
      if (!list) list = { tag: ordered ? "ol" : "ul", items: [] };
      for (const l of lines) list.items.push(BULLET_RE.exec(l.trim())[1]);
      continue;
    }
    closeList();
    out.push(`<p ${P_STYLE}>${escInline(block).replace(/\n/g, "<br />")}</p>`);
  }
  closeList();
  return out.join("\n");
}

// Inline styles so the table survives Gmail / Outlook sanitising
const TH_STYLE = 'style="padding:8px 14px;border:1px solid #d1d5db;background:#f3f4f6;text-align:left;font-family:Arial,sans-serif;font-size:14px;color:#1f2937;"';
const TD_STYLE = 'style="padding:8px 14px;border:1px solid #d1d5db;font-family:Arial,sans-serif;font-size:14px;color:#1f2937;"';

const linkOrMissing = (a, links) => {
  const url = (links[`${a.grade}||${a.relationship}`] ?? "").trim();
  return url || `[FORM LINK MISSING — ${a.grade} / ${a.relationship}]`;
};

const displayName = (a) =>
  `${a.officerName}${a.grade && a.grade !== "(no grade)" ? ` (${a.grade})` : ""}`;

// Plain-text table, one row per assignment — only assessment types that apply
export function formatAssignments(list, links) {
  const rows = list.map((a) => ({
    type: `${a.relationship} assessment`,
    name: displayName(a),
    link: linkOrMissing(a, links),
  }));
  const pad = (s, w) => s + " ".repeat(Math.max(0, w - s.length));
  const wType = Math.max("Assessment type".length, ...rows.map((r) => r.type.length));
  const wName = Math.max("Targeted Name".length, ...rows.map((r) => r.name.length));
  const line = (r) => `| ${pad(r.type, wType)} | ${pad(r.name, wName)} | ${r.link}`;
  return [
    `| ${pad("Assessment type", wType)} | ${pad("Targeted Name", wName)} | Link`,
    `| ${"-".repeat(wType)} | ${"-".repeat(wName)} | ${"-".repeat(4)}`,
    ...rows.map(line),
  ].join("\n");
}

// Real HTML <table> version for the BodyHTML column
export function formatAssignmentsHtml(list, links) {
  const head = `<tr><th ${TH_STYLE}>Assessment type</th><th ${TH_STYLE}>Targeted Name</th><th ${TH_STYLE}>Link</th></tr>`;
  const body = list
    .map((a) => {
      const url = (links[`${a.grade}||${a.relationship}`] ?? "").trim();
      const linkCell = url
        ? `<a href="${htmlEscape(url)}" style="color:#4f46e5;">Open form</a>`
        : `<span style="color:#b91c1c;font-weight:bold;">FORM LINK MISSING — ${htmlEscape(a.grade)} / ${htmlEscape(a.relationship)}</span>`;
      return `<tr><td ${TD_STYLE}>${htmlEscape(`${a.relationship} assessment`)}</td><td ${TD_STYLE}>${htmlEscape(displayName(a))}</td><td ${TD_STYLE}>${linkCell}</td></tr>`;
    })
    .join("");
  return `<table style="border-collapse:collapse;margin:8px 0;">${head}${body}</table>`;
}

export const TABLE_MARKER = "\u0000TABLE\u0000";

// Turns the plain-text template into an HTML email body:
// blank-line-separated blocks become <p> (with **bold**, __underline__, *italic*,
// `code` inline and - / 1. lists), the assignments marker becomes the table
export function htmlBody(text, assignments, links) {
  return String(text)
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (p === TABLE_MARKER ? formatAssignmentsHtml(assignments, links) : richTextToHtml(p)))
    .join("\n");
}

export function buildEmails(assignments, links, settings) {
  const byAssessor = new Map();
  for (const a of assignments) {
    const key = a.assessorEmail.toLowerCase();
    let e = byAssessor.get(key);
    if (!e) {
      e = { key, to: a.assessorEmail, assessorName: a.assessorName, assignments: [], subject: "", body: "", missing: 0 };
      byAssessor.set(key, e);
    }
    if (!e.assessorName && a.assessorName) e.assessorName = a.assessorName;
    e.assignments.push(a);
  }

  const emails = [...byAssessor.values()];
  for (const e of emails) {
    e.assignments.sort((a, b) => relSort(a.relationship, b.relationship) || a.officerName.localeCompare(b.officerName));
    e.missing = e.assignments.filter((a) => !(links[`${a.grade}||${a.relationship}`] ?? "").trim()).length;
    const n = e.assignments.length;
    const vars = {
      assessor_name: e.assessorName || "Colleague",
      org: settings.org.trim() || "our organisation",
      deadline: settings.deadline.trim() || "the announced deadline",
      officer_count: String(n),
      plural: n === 1 ? "" : "s",
      assignments: formatAssignments(e.assignments, links),
      signature: settings.signature.trim() || "The HR Team",
    };
    e.subject = stripColor(fill(settings.subject, vars));
    e.body = stripColor(fill(settings.body, vars));
    e.bodyHtml = htmlBody(fill(settings.body, { ...vars, assignments: TABLE_MARKER }), e.assignments, links);
  }
  return emails.sort((a, b) => (a.assessorName || a.to).localeCompare(b.assessorName || b.to));
}
