// Generates one contribution report per team member: docs/contributions/Contribution_<Name>.docx
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, ExternalHyperlink, HeadingLevel, LevelFormat,
} = require("docx");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "docs", "contributions");
const REPO = "https://github.com/elaryscj/INF202_Final";
const MIRO = "https://miro.com/app/board/uXjVEFi-TV0=/";
const FONT = "Arial";

const link = (text, url) => new ExternalHyperlink({
  link: url, children: [new TextRun({ text, style: "Hyperlink" })],
});
const runs = (x) => [].concat(x).map(t => typeof t === "string" ? new TextRun(t) : t);
const p = (x, opts = {}) => new Paragraph({ spacing: { after: 120 }, ...opts, children: runs(x) });
const b = (t) => new TextRun({ text: t, bold: true });
const h1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const bullet = (x) => new Paragraph({ numbering: { reference: "bul", level: 0 }, spacing: { after: 60 }, children: runs(x) });
const file = (rel, note) => bullet([link(rel, `${REPO}/blob/main/${rel}`), new TextRun(` - ${note}`)]);

const members = [
  {
    name: "Yelarys Serzhanuly", id: "250118013", short: "Yelarys_Serzhanuly",
    role: "Database implementation, transactions, GitHub repository, bonus web application",
    done: [
      "Imported the Global Superstore dataset (51,290 rows, 24 columns) into SQLite unchanged as the raw_data table (build.py).",
      "Created 14 normalized tables with PRIMARY KEY, FOREIGN KEY, UNIQUE, NOT NULL and CHECK constraints.",
      "Populated the tables with INSERT ... SELECT DISTINCT, converted dates to ISO format, added indexes and views.",
      "Wrote the constraints demo: 7 statements that violate PK, UNIQUE, FK, CHECK and NOT NULL; all fail as expected.",
      "Wrote the transactions demo: COMMIT, ROLLBACK, rollback after an error and SAVEPOINT.",
      "Set up the team GitHub repository and assembled the Progress Report.",
    ],
    progress: ["Bonus web application on top of superstore.db."],
    files: [
      ["build.py", "builds superstore.db from the CSV"],
      ["sql/01_create_tables.sql", "tables, keys, constraints"],
      ["sql/02_populate.sql", "data migration from raw_data"],
      ["sql/03_constraints_demo.sql", "constraint checks"],
      ["sql/05_transactions.sql", "transactions"],
      ["docs/Progress_Report.docx", "progress report"],
    ],
  },
  {
    name: "Alsu Sharafiyeva", id: "250118002", short: "Alsu_Sharafiyeva",
    role: "ER diagram, keys, functional dependencies, closures, normalization (1NF to BCNF)",
    done: [
      "Took part in testing functional dependencies on the real data with GROUP BY ... HAVING COUNT(DISTINCT ...) > 1. The results changed the design: Order ID and Product ID are not unique, so surrogate keys are used, and the region is stored on the order.",
      "ER diagram: 14 entities with primary keys, foreign keys, alternate keys and cardinalities, drawn in Miro.",
    ],
    progress: [
      "Candidate, primary and foreign keys for every table.",
      "Full set of functional dependencies and attribute closures.",
      "Normalization steps from 1NF to BCNF.",
    ],
    files: [
      ["docs/er_diagram.png", "ER diagram (image)"],
      ["docs/er_diagram.mmd", "ER diagram source"],
    ],
  },
  {
    name: "Segizbay Agabek", id: "250118006", short: "Segizbay_Agabek",
    role: "Research questions and SQL queries, relational algebra, charts, presentation",
    done: [
      "Formulated 5 research questions: profit by market and category, effect of discounts, sales trends 2011-2014, shipping speed by order priority, value of customer segments.",
      "SQL queries: basic SELECT, aggregation, JOINs, subqueries, set operations, division and queries for RQ1-RQ5.",
    ],
    progress: [
      "Relational algebra expressions for the main queries.",
      "Charts for RQ1-RQ5.",
      "Final presentation slides.",
    ],
    files: [["sql/04_queries.sql", "queries and research questions RQ1-RQ5"]],
  },
];

function build(m) {
  const children = [
    h1("INF 202 Final Project - Individual Contribution"),
    p([b("Project: "), "Global Superstore - relational database design and SQL-based sales analysis"]),
    p([b("Student: "), `${m.name} (${m.id})`]),
    p([b("Role in the team: "), m.role]),
    p([b("Team: "), "Segizbay Agabek (250118006), Alsu Sharafiyeva (250118002), Yelarys Serzhanuly (250118013)"]),
    h2("Completed"),
    ...m.done.map(bullet),
    h2("In progress"),
    ...m.progress.map(bullet),
    h2("My files in the repository"),
    ...m.files.map(([f, n]) => file(f, n)),
    h2("Links"),
    bullet([new TextRun("GitHub repository: "), link(REPO, REPO)]),
    bullet([new TextRun("ER diagram in Miro: "), link(MIRO, MIRO)]),
    bullet([new TextRun("Progress report: "), link("docs/Progress_Report.docx", `${REPO}/blob/main/docs/Progress_Report.docx`)]),
  ];
  return new Document({
    styles: { default: { document: { run: { font: FONT, size: 22 } } } },
    numbering: { config: [{ reference: "bul", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", indent: { left: 400, hanging: 260 } }] }] },
    sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, children }],
  });
}

fs.mkdirSync(OUT, { recursive: true });
(async () => {
  for (const m of members) {
    const f = path.join(OUT, `Contribution_${m.short}.docx`);
    fs.writeFileSync(f, await Packer.toBuffer(build(m)));
    console.log("wrote", path.relative(ROOT, f));
  }
})();
