// Builds docs/INF202_Final_Report.docx
// Usage: python3 tools/run_queries.py && node tools/final_report.js
const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  HeadingLevel, AlignmentType, WidthType, ShadingType, BorderStyle, LevelFormat,
  PageBreak, Footer, PageNumber, TableOfContents,
} = require("docx");

const ROOT = path.resolve(__dirname, "..");
const DOCS = path.join(ROOT, "docs");
const FONT = "Arial";
const MONO = "Consolas";
const W = 9638; // A4 width minus 2 cm margins, DXA

// ---------------------------------------------------------------- helpers
function inline(text, base = {}) {
  // **bold** and `code` inside a line
  const runs = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let last = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > last) runs.push(new TextRun({ text: text.slice(last, m.index), ...base }));
    const t = m[0];
    if (t.startsWith("**")) runs.push(new TextRun({ text: t.slice(2, -2), bold: true, ...base }));
    else runs.push(new TextRun({ text: t.slice(1, -1), font: MONO, size: 19, ...base }));
    last = m.index + t.length;
  }
  if (last < text.length) runs.push(new TextRun({ text: text.slice(last), ...base }));
  return runs;
}
const p = (text, opts = {}) => new Paragraph({ spacing: { after: 120 }, ...opts, children: typeof text === "string" ? inline(text) : text });
const h1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const h3 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(t)] });
const bullet = (t) => new Paragraph({ numbering: { reference: "bul", level: 0 }, spacing: { after: 60 }, children: inline(t) });
const num = (t, ref = "num") => new Paragraph({ numbering: { reference: ref, level: 0 }, spacing: { after: 60 }, children: inline(t) });
const pageBreak = () => new Paragraph({ children: [new PageBreak()] });
const caption = (t) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: t, italics: true, size: 18, color: "555555" })] });

function codeBlock(text) {
  const lines = text.replace(/\s+$/, "").split("\n");
  return lines.map((ln, i) => new Paragraph({
    shading: { fill: "F3F5F9", type: ShadingType.CLEAR, color: "auto" },
    spacing: { after: i === lines.length - 1 ? 140 : 0, line: 240 },
    indent: { left: 120, right: 120 },
    children: [new TextRun({ text: ln.length ? ln : " ", font: MONO, size: 17 })],
  }));
}

const border = { style: BorderStyle.SINGLE, size: 4, color: "B0B7C3" };
const borders = { top: border, bottom: border, left: border, right: border };
function table(header, rows, widths) {
  if (!widths) {
    // width proportional to content length, min share
    const len = header.map((h, i) => Math.max(String(h).length, ...rows.map(r => Math.min(String(r[i] ?? "").length, 40))) + 3);
    const sum = len.reduce((a, c) => a + c, 0);
    widths = len.map(l => Math.floor(W * l / sum));
    widths[widths.length - 1] += W - widths.reduce((a, c) => a + c, 0);
  }
  const total = widths.reduce((a, c) => a + c, 0);
  const small = header.length > 6 ? 15 : 17;
  const cell = (text, i, head) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA },
    borders,
    shading: head ? { fill: "E3E9F3", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 40, bottom: 40, left: 80, right: 80 },
    children: [new Paragraph({ children: inline(String(text ?? ""), { size: small, bold: head || undefined }) })],
  });
  return [new Table({
    width: { size: total, type: WidthType.DXA },
    columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, children: header.map((t, i) => cell(t, i, true)) }),
      ...rows.map(r => new TableRow({ children: r.map((t, i) => cell(t, i, false)) })),
    ],
  }), new Paragraph({ spacing: { after: 100 }, children: [] })];
}

function image(file, widthPx, cap) {
  const buf = fs.readFileSync(path.join(DOCS, file));
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20); // PNG header
  const width = widthPx, height = Math.round(widthPx * h / w);
  const out = [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 },
    children: [new ImageRun({ type: "png", data: buf, transformation: { width, height } })] })];
  if (cap) out.push(caption(cap));
  return out;
}

// Minimal markdown -> docx (headings, paragraphs, lists, tables, code)
function md(text, { shift = 0, skipTitle = true } = {}) {
  const out = [];
  const lines = text.split("\n");
  let i = 0, para = [];
  const flush = () => { if (para.length) { out.push(p(para.join(" "))); para = []; } };
  while (i < lines.length) {
    const ln = lines[i];
    if (ln.startsWith("```")) {
      flush(); const buf = []; i++;
      while (i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i++]);
      out.push(...codeBlock(buf.join("\n"))); i++; continue;
    }
    const hm = ln.match(/^(#{1,4})\s+(.*)/);
    if (hm) {
      flush();
      const lvl = hm[1].length + shift;
      if (!(skipTitle && hm[1].length === 1)) out.push(lvl <= 2 ? h2(hm[2]) : h3(hm[2]));
      i++; continue;
    }
    if (ln.startsWith("|")) {
      flush(); const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) {
        const cells = lines[i].trim().slice(1, -1).split("|").map(c => c.trim());
        if (!cells.every(c => /^-+$/.test(c))) rows.push(cells);
        i++;
      }
      out.push(...table(rows[0], rows.slice(1))); continue;
    }
    const bm = ln.match(/^\s*-\s+(.*)/);
    if (bm) {
      flush(); let item = bm[1]; i++;
      while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*-\s/.test(lines[i])) item += " " + lines[i++].trim();
      out.push(bullet(item)); continue;
    }
    const nm = ln.match(/^\d+\.\s+(.*)/);
    if (nm) {
      flush(); let item = nm[1]; i++;
      while (i < lines.length && /^\s{2,}\S/.test(lines[i])) item += " " + lines[i++].trim();
      out.push(p(item, { indent: { left: 360 } })); continue;
    }
    if (!ln.trim()) { flush(); i++; continue; }
    para.push(ln.trim()); i++;
  }
  flush();
  return out;
}

const fmt = (v) => {
  if (v === null || v === undefined) return "—";
  if (typeof v === "number") {
    if (Number.isInteger(v)) return Math.abs(v) >= 10000 ? v.toLocaleString("en-US") : String(v);
    return Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(Math.round(v * 1000) / 1000);
  }
  return String(v);
};

// ---------------------------------------------------------------- data
const results = JSON.parse(fs.readFileSync(path.join(DOCS, "results", "query_results.json"), "utf8"));
const R = Object.fromEntries(results.map(r => [r.label, r]));
const ra = fs.readFileSync(path.join(DOCS, "relational_algebra.md"), "utf8");
const RA = {};
{ const re = /\*\*([A-Z]+\d+)\.\*\*[^\n]*\n+```\n([\s\S]*?)```/g; let m;
  while ((m = re.exec(ra))) RA[m[1]] = m[2]; }
const keysMd = fs.readFileSync(path.join(DOCS, "keys_fd_normalization.md"), "utf8");
const sections = {};
keysMd.split(/\n(?=## )/).forEach(s => { const m = s.match(/^## (\d)\./); if (m) sections[m[1]] = s; });

function resultTable(label, maxRows = 12) {
  const r = R[label];
  if (!r.rows.length) return [p("*Result: 0 rows (empty set).*".replace(/\*/g, ""))];
  const idCol = r.columns.map(c => /(^|_)id$|row_id|decile|yr|month/.test(c));
  const rows = r.rows.slice(0, maxRows).map(row => row.map((v, i) => idCol[i] ? String(v) : fmt(v)));
  const out = table(r.columns, rows);
  if (r.row_count > maxRows) out.splice(1, 0, p(`(first ${maxRows} of ${r.row_count.toLocaleString("en-US")} rows)`, { spacing: { after: 100 } }));
  return out;
}

function query(label, title, why, meaning, { maxRows = 10, showRa = true } = {}) {
  const r = R[label];
  const out = [h3(`${label}. ${title}`)];
  out.push(p([new TextRun({ text: "What and why: ", bold: true }), ...inline(why)]));
  out.push(...codeBlock(r.sql));
  if (showRa && RA[label]) {
    out.push(p([new TextRun({ text: "Relational algebra:", bold: true })], { spacing: { after: 60 } }));
    out.push(...codeBlock(RA[label]));
  }
  out.push(p([new TextRun({ text: "Result:", bold: true })], { spacing: { after: 60 } }));
  out.push(...resultTable(label, maxRows));
  if (meaning) out.push(p([new TextRun({ text: "Meaning: ", bold: true }), ...inline(meaning)]));
  return out;
}

// ---------------------------------------------------------------- content
const ch = [];

// Title page
ch.push(
  new Paragraph({ spacing: { before: 2400, after: 200 }, alignment: AlignmentType.CENTER, children: [new TextRun({ text: "INF 202 – Database Management Systems 1", size: 28, color: "444444" })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 300 }, children: [new TextRun({ text: "Final Group Project", size: 28, color: "444444" })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 200 }, children: [new TextRun({ text: "Global Superstore", bold: true, size: 56, color: "1B365D" })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 1200 }, children: [new TextRun({ text: "Relational database design, normalization and SQL-based sales analysis", size: 28 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 80 }, children: [new TextRun({ text: "Team", bold: true, size: 24 })] }),
  ...["Segizbay Agabek – 250118006", "Alsu Sharafiyeva – 250118002", "Yelarys Serzhanuly – 250118013"].map(t =>
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: t, size: 24 })] })),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 600, after: 60 }, children: [new TextRun({ text: "Instructor: Dina Kengesbay", size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: "SDU, December 2026", size: 22 })] }),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: "Repository: github.com/elaryscj/INF202_Final", size: 20, color: "555555" })] }),
  pageBreak(),
  new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("Contents")] }),
  new TableOfContents("Contents", { hyperlink: true, headingStyleRange: "1-2" }),
  p("(If the table of contents is empty, right-click it in Word and choose Update Field.)", { children: [new TextRun({ text: "(If the table of contents is empty, right-click it in Word and choose Update Field.)", italics: true, size: 18, color: "777777" })] }),
  pageBreak(),
);

// 1. Dataset
ch.push(
  h1("1. Dataset and domain"),
  p("We use the **Global Superstore** dataset (Kaggle, file `Global_Superstore2.csv`). It contains the order lines of an international retailer that sells office supplies, furniture and technology products to consumers and companies in 147 countries from 2011 to 2014. One row of the file is one product line of one customer order."),
  ...table(["Property", "Value"], [
    ["Source", "Kaggle – Global Superstore (Global_Superstore2.csv)"],
    ["Rows (order lines)", "51,290 (requirement: ≥ 10,000)"],
    ["Columns", "24 (requirement: ≥ 10)"],
    ["Period", "January 2011 – December 2014"],
    ["Distinct orders / customers / products", "25,754 / 1,590 / 10,768"],
    ["Geography", "147 countries, 1,119 states, 3,812 cities, 7 markets, 18 regions"],
    ["Measures", "Sales, Quantity, Discount, Profit, Shipping Cost"],
  ], [3600, 6038]),
  p("The domain is retail sales. The data describes who buys (customer, segment), what is bought (product, sub-category, category), where it is delivered (city, state, country, region, market), how it is shipped (ship mode, priority, dates) and the money of each line (sales, discount, profit, shipping cost). This lets us ask business questions about profit, discounts, growth, shipping and customer value."),
  h2("1.1 Original columns"),
  ...table(["Group", "Columns"], [
    ["Line", "Row ID, Sales, Quantity, Discount, Profit, Shipping Cost"],
    ["Order", "Order ID, Order Date, Ship Date, Ship Mode, Order Priority"],
    ["Customer", "Customer ID, Customer Name, Segment"],
    ["Location", "City, State, Country, Postal Code, Region, Market"],
    ["Product", "Product ID, Product Name, Sub-Category, Category"],
  ], [2000, 7638]),
  h2("1.2 Entities identified in the raw data"),
  p("From the columns we identified these entities: Customer, Segment, Order, Product, Sub-category, Category, Ship mode, Order priority, City, State, Country, Region and Market. The order line is the M:N relationship between Order and Product. It has its own attributes (sales, quantity, discount, profit, shipping cost)."),
);

// 2. Research questions
ch.push(
  h1("2. Research questions"),
  num("**RQ1.** Which markets and product categories bring the most profit, and which sub-categories lose money in which markets?", "rq"),
  num("**RQ2.** How does the discount level affect profitability?", "rq"),
  num("**RQ3.** How did sales and profit change over time (year-over-year growth and seasonality)?", "rq"),
  num("**RQ4.** Is shipping fast and cost-efficient for urgent orders (order priority × ship mode)?", "rq"),
  num("**RQ5.** Which customer segments are most valuable, and how concentrated is profit among customers?", "rq"),
  p("Each question needs joins over several tables, grouping and aggregation, and some need window functions (LAG, NTILE). The answers are in Section 9."),
);

// 3. ER model
ch.push(
  pageBreak(),
  h1("3. ER model"),
  p("The ER diagram was made in Miro (board: miro.com/app/board/uXjVEFi-TV0=). The same diagram is in the repository as `docs/er_diagram.png` (Mermaid source `docs/er_diagram.mmd`). It shows 14 entities with all attributes, primary keys (PK), foreign keys (FK), unique keys (UK) and the cardinalities in crow's-foot notation."),
  ...image("er_diagram.png", 620, "Figure 1. ER diagram of the Global Superstore database (14 entities)"),
  h2("3.1 Relationships and cardinalities"),
  ...md(sections["6"].split("\n").slice(2).join("\n").split("**Ternary")[0]),
  h2("3.2 Ternary relationships"),
  p("**Ternary relationship.** " + sections["6"].split("**Ternary relationship.**")[1].trim().replace(/\n/g, " ")),
  p("**1:1 relationships.** The dataset has no 1:1 relationship: every reference table has many rows on the other side. We did not create one artificially."),
);

// 4. Relational schema
const schemaRows = [
  ["market", "market_id PK, market_name UK", "7"],
  ["region", "region_id PK, region_name, market_id FK→market; UK(region_name, market_id)", "18"],
  ["country", "country_id PK, country_name UK", "147"],
  ["state", "state_id PK, state_name, country_id FK→country; UK(state_name, country_id)", "1,119"],
  ["city", "city_id PK, city_name, state_id FK→state; UK(city_name, state_id)", "3,812"],
  ["segment", "segment_id PK, segment_name UK", "3"],
  ["customer", "customer_id PK, customer_code UK, customer_name, segment_id FK→segment", "1,590"],
  ["category", "category_id PK, category_name UK", "3"],
  ["sub_category", "sub_category_id PK, sub_category_name UK, category_id FK→category", "17"],
  ["product", "product_id PK, product_code, product_name, sub_category_id FK→sub_category; UK(product_code, product_name)", "10,768"],
  ["ship_mode", "ship_mode_id PK, ship_mode_name UK", "4"],
  ["order_priority", "priority_id PK, priority_name UK, priority_rank UK CHECK 1–4", "4"],
  ["orders", "order_id PK, order_code, customer_id FK, order_date, ship_date, ship_mode_id FK, priority_id FK, city_id FK, region_id FK, postal_code; UK(order_code, customer_id, order_date); CHECK ship_date ≥ order_date", "25,754"],
  ["order_item", "row_id PK, order_id FK→orders ON DELETE CASCADE, product_id FK→product, sales, quantity, discount, profit, shipping_cost; CHECKs", "51,290"],
  ["raw_data", "the original 24 CSV columns (TEXT), unchanged", "51,290"],
];
ch.push(
  h1("4. Relational schema and keys"),
  p("Every entity of the ER diagram became one table. The M:N relationship Order–Product became the associative table `order_item`. All tables were created in `sql/01_create_tables.sql`."),
  ...table(["Table", "Columns and constraints", "Rows"], schemaRows, [1500, 7238, 900]),
  h2("4.1 Key types for every table"),
  ...md(sections["5"].split("\n").slice(1).join("\n")),
  h2("4.2 Important design decisions"),
  bullet("**Region is stored per order, not per city or country.** Austria/Vienna is booked under both EU/Central and EMEA/EMEA, so neither city nor country determines the region. Storing region_id in orders keeps the data exactly as it is in the source."),
  bullet("**Product key is (product_code, product_name).** 457 product codes are reused for different product names in the source."),
  bullet("**Order key is (order_code, customer_id, order_date).** 659 order codes are reused by different customers."),
  bullet("**priority_rank** (Low = 1 … Critical = 4) is the only data that is not in the CSV. It is **supporting data added by the team** so that priorities can be sorted from least to most urgent. It is marked as such in the SQL code."),
  bullet("**Dates** are converted from 'DD-MM-YYYY' text to ISO 'YYYY-MM-DD', so that BETWEEN, ORDER BY and strftime() work correctly."),
);

// 5. Implementation / transformation
ch.push(
  pageBreak(),
  h1("5. Database implementation"),
  h2("5.1 From raw_data to the final tables"),
  p("`build.py` (Python standard library only) creates `superstore.db` in three steps:"),
  num("Import the CSV **unchanged** into `raw_data` (24 TEXT columns, 51,290 rows). The file is in Windows-1252 encoding (e.g. \"Montréal\"), so it is decoded and stored as UTF-8.", "steps"),
  num("Run `sql/01_create_tables.sql`: creates the 14 tables with PK, FK, UNIQUE, CHECK and NOT NULL constraints.", "steps"),
  num("Run `sql/02_populate.sql` in **one transaction**: fills the tables with INSERT … SELECT DISTINCT from raw_data, then creates indexes and views.", "steps"),
  p("The transformation order follows the foreign keys: first the parent look-up tables, then the entities, then orders and finally order_item. Example – filling the order headers (one row per order key) and converting the dates:"),
  ...codeBlock(`INSERT INTO orders (order_code, customer_id, order_date, ship_date,
                    ship_mode_id, priority_id, city_id, region_id, postal_code)
SELECT DISTINCT r."Order ID", cu.customer_id,
       substr(r."Order Date",7,4)||'-'||substr(r."Order Date",4,2)||'-'||substr(r."Order Date",1,2),
       substr(r."Ship Date",7,4)||'-'||substr(r."Ship Date",4,2)||'-'||substr(r."Ship Date",1,2),
       sm.ship_mode_id, op.priority_id, ci.city_id, rg.region_id,
       NULLIF(r."Postal Code", '')
FROM raw_data r
JOIN customer cu       ON cu.customer_code  = r."Customer ID"
JOIN ship_mode sm      ON sm.ship_mode_name = r."Ship Mode"
JOIN order_priority op ON op.priority_name  = r."Order Priority"
JOIN country co ON co.country_name = r."Country"
JOIN state st   ON st.state_name = r."State" AND st.country_id = co.country_id
JOIN city ci    ON ci.city_name  = r."City"  AND ci.state_id   = st.state_id
JOIN market mk  ON mk.market_name = r."Market"
JOIN region rg  ON rg.region_name = r."Region" AND rg.market_id = mk.market_id;`),
  ...table(["Table", "Rows after build", "Built from"], [
    ["raw_data", "51,290", "CSV file, unchanged"],
    ["market / region", "7 / 18", "DISTINCT Market; DISTINCT (Region, Market)"],
    ["country / state / city", "147 / 1,119 / 3,812", "DISTINCT Country; (State, Country); (City, State, Country)"],
    ["segment / customer", "3 / 1,590", "DISTINCT Segment; DISTINCT Customer ID"],
    ["category / sub_category / product", "3 / 17 / 10,768", "DISTINCT values; (Product ID, Product Name)"],
    ["ship_mode / order_priority", "4 / 4", "DISTINCT values (+ priority_rank, team data)"],
    ["orders", "25,754", "DISTINCT (Order ID, Customer ID, Order Date)"],
    ["order_item", "51,290", "one row per CSV row (Row ID)"],
  ], [3000, 2200, 4438]),
  p("**Lossless check:** query E6 joins all tables back and compares them with raw_data using EXCEPT. The result is **0 lost rows**, so no data was lost or changed by the transformation. `PRAGMA foreign_key_check` returns 0 violations."),
  h2("5.2 Constraints work (sql/03_constraints_demo.sql)"),
  p("Each statement below tries to break a rule. SQLite rejects every one of them:"),
  ...table(["#", "Test", "SQLite answer"], [
    ["1", "INSERT order_item with an existing row_id (PK)", "UNIQUE constraint failed: order_item.row_id"],
    ["2", "INSERT customer with an existing customer_code (alternate key)", "UNIQUE constraint failed: customer.customer_code"],
    ["3", "INSERT order_item for order 999999 that does not exist (FK)", "FOREIGN KEY constraint failed"],
    ["4", "DELETE segment 'Consumer' that customers still use (FK)", "FOREIGN KEY constraint failed"],
    ["5", "INSERT order_item with discount = 1.5", "CHECK constraint failed: discount BETWEEN 0 AND 1"],
    ["6", "INSERT order shipped before it was ordered", "CHECK constraint failed: ship_date >= order_date"],
    ["7", "INSERT product with NULL name", "NOT NULL constraint failed: product.product_name"],
    ["8", "PRAGMA foreign_key_check", "no rows (no violations)"],
  ], [500, 4800, 4338]),
);

// 6. FD and normalization
ch.push(
  pageBreak(),
  h1("6. Functional dependencies and normalization"),
  p("All dependencies were checked on the data with SQL: X → Y holds only if `SELECT X FROM raw_data GROUP BY X HAVING COUNT(DISTINCT Y) > 1` returns no rows."),
  ...["1", "2", "3", "4"].flatMap(n => md(sections[n].replace(/^## (\d)\./, "## 6.$1"))),
);

// 7. SQL
ch.push(
  pageBreak(),
  h1("7. SQL queries and relational algebra"),
  p("All queries are in `sql/04_queries.sql`. The results below were produced by `tools/run_queries.py` on the final database. Many queries use the view `v_order_lines` (Section 8), which joins all 14 tables into one row per order line. In the relational algebra we write it as L = OI ⋈ O ⋈ C ⋈ SG ⋈ P ⋈ SC ⋈ CA ⋈ SM ⋈ OP ⋈ CI ⋈ ST ⋈ CO ⋈ R ⋈ M."),
  ...table(["Symbol", "Meaning", "Symbol", "Meaning"], [
    ["σ", "selection (WHERE)", "∪ ∩ −", "union, intersection, difference"],
    ["π", "projection (SELECT)", "×", "Cartesian product (CROSS JOIN)"],
    ["⋈", "natural / theta join", "÷", "division"],
    ["⟕", "left outer join", "γ", "grouping and aggregation"],
    ["⋉", "semi-join (IN / EXISTS)", "ρ", "rename"],
  ], [1100, 3719, 1100, 3719]),
  h2("7.1 Basic SQL: SELECT, WHERE, ORDER BY, DISTINCT"),
  ...query("A1", "Ten largest order lines of 2014", "filtering by a date range and sorting; shows which products make the biggest single sales.", "copiers and other office machines make the largest single lines."),
  ...query("A2", "Ship modes used for Critical orders", "DISTINCT removes duplicate values.", "Critical orders are never sent by Standard Class."),
  ...query("A3", "Loss-making Technology lines with a big discount", "several conditions combined with AND; finds expensive mistakes in pricing.", "3D printers and phones sold at 50–70% discount lose thousands of dollars per line."),
  ...query("A4", "Corporate customers whose name starts with 'A'", "LIKE pattern matching and a join with segment.", "the same name can belong to two customer codes (Aaron Hawkins), which is why the name is not a key.", { maxRows: 6 }),
  h2("7.2 Functions and aggregation: COUNT, SUM, AVG, MIN, MAX, GROUP BY, HAVING"),
  ...query("B1", "Overall KPIs", "all five aggregate functions in one query.", "12.6 million dollars of sales with 1.47 million profit (11.6% margin); the average discount is 14.3%."),
  ...query("B2", "Sub-categories with negative total profit", "GROUP BY with a HAVING filter on the aggregate.", "Tables is the only sub-category that loses money overall (−64,083)."),
  ...query("B3", "Shipping days per ship mode", "date function julianday() with AVG, MIN, MAX.", "the ship modes keep their promise: Same Day ≈ 0 days, Standard ≈ 5 days."),
  h2("7.3 Joins"),
  ...query("C1", "INNER JOIN – top 10 countries by sales", "a chain of inner joins through the geography tables.", "the US is the largest single country, followed by Australia and France."),
  ...query("C2", "LEFT JOIN – customers with no orders in 2014", "a left outer join keeps customers without a matching order; IS NULL finds them.", "79 customers did not buy in the last year: a list for a re-activation campaign.", { maxRows: 6 }),
  ...query("C3", "CROSS JOIN – every segment × category", "the Cartesian product makes all 9 combinations, LEFT JOIN adds sales (0 if none).", "every segment buys every category; Consumer × Technology is the largest cell."),
  ...query("C4", "Self join – sub-categories bought together", "order_item joined with itself on the same order.", "Binders + Storage is the most common pair, useful for cross-selling.", { maxRows: 6 }),
  h2("7.4 Subqueries: IN, EXISTS, NOT EXISTS, ANY, ALL, correlated"),
  ...query("D1", "IN (non-correlated) – customers who bought Tables", "the inner query runs once and returns a set of customer ids.", null, { maxRows: 5 }),
  ...query("D2", "Correlated subquery – products above their sub-category average", "the inner query uses p.sub_category_id from the outer query, so it is evaluated for each product.", "a video-conferencing unit and a copier are far above the average of their sub-categories.", { maxRows: 6 }),
  ...query("D3", "EXISTS – customers with a Critical order shipped Same Day", "EXISTS stops at the first matching row.", null, { maxRows: 5 }),
  ...query("D4", "NOT EXISTS – products never sold with a discount", "finds rows with no match in the inner query.", "2,154 of 10,768 products were always sold at full price."),
  p("**ANY and ALL.** SQLite does not support the `ANY` and `ALL` operators. We rewrote them with the equivalent aggregates: `x > ALL (S)` ≡ `x > (SELECT MAX(...) FROM S)` and `x > ANY (S)` ≡ `x > (SELECT MIN(...) FROM S)`. The comments in the SQL file show the original form."),
  ...query("D5", "\"> ALL\" – lines more profitable than every Furniture line", "rewritten with MAX.", "19 Technology lines beat the best Furniture line.", { maxRows: 6 }),
  ...query("D6", "\"> ANY\" – markets with a higher average discount than at least one US region", "rewritten with MIN over a derived table.", "all markets except EU and Canada pass; EMEA has the highest average discount (19.6%)."),
  ...query("D7", "Subquery in FROM – average order value per segment", "a derived table first sums each order, then the outer query averages.", "the average order is about $490 in every segment."),
  h2("7.5 Set operations and division"),
  ...query("E1", "UNION – top-10 by sales or top-10 by profit", "UNION removes duplicates: 20 names give 15 customers, so 5 are in both lists.", null, { maxRows: 15 }),
  ...query("E2", "INTERSECT – customers who bought in both 2011 and 2014", "intersection of two sets of customer ids.", "1,256 of 1,590 customers (79%) are still active after four years."),
  ...query("E3", "EXCEPT – sub-categories sold in the EU but never in Africa", "difference of two sets.", "the result is empty: every sub-category sold in the EU is also sold in Africa (full product coverage)."),
  ...query("E4", "DIVISION – customers who bought from every category", "SQL has no ÷ operator; it is written with a double NOT EXISTS (\"there is no category that this customer did not buy\").", "1,352 customers (85%) bought from all three categories."),
  ...query("E5", "DIVISION – customers who ordered in every year 2011–2014", "a second division example, divisor = the set of years.", null, { maxRows: 5 }),
  ...query("E6", "Lossless-join check", "EXCEPT between raw_data and the joined tables.", "0 rows: the decomposition is lossless.", { showRa: false }),
);

// 8. Views & indexes, transactions
ch.push(
  pageBreak(),
  h1("8. Views, indexes and transactions"),
  h2("8.1 Views"),
  bullet("`v_order_lines` – one flat row per order line, joining all 14 tables. Used by most analysis queries and by the web app, so nobody has to write 13 joins."),
  bullet("`v_customer_summary` – number of orders, total sales and total profit per customer (LEFT JOIN, so customers without orders would also appear). Used by RQ5 and E1."),
  h2("8.2 Indexes"),
  p("Six indexes were created on the foreign keys and filters that the queries use most: `idx_item_order`, `idx_item_product`, `idx_orders_cust`, `idx_orders_date`, `idx_orders_region`, `idx_product_sub`. `sql/06_views_indexes.sql` shows the effect with EXPLAIN QUERY PLAN:"),
  ...codeBlock(`EXPLAIN QUERY PLAN
SELECT * FROM orders WHERE order_date BETWEEN '2014-01-01' AND '2014-01-31';
-- with the index:     SEARCH orders USING INDEX idx_orders_date (order_date>? AND order_date<?)
-- index dropped:      SCAN orders        (reads all 25,754 rows)`),
  h2("8.3 Transactions and ACID (sql/05_transactions.sql)"),
  ...table(["Demo", "What happens", "Result"], [
    ["1. COMMIT", "an order header and two lines are inserted in one transaction", "1 order, 2 lines, total 165.0 saved"],
    ["2. ROLLBACK by decision", "sales of order 1 multiplied by 10, then ROLLBACK", "408.3 → 4083.0 inside → 408.3 after"],
    ["3. ROLLBACK after error", "first line valid, second line breaks CHECK (discount 1.5)", "CHECK constraint failed; 0 lines saved"],
    ["4. SAVEPOINT", "two updates, ROLLBACK TO SAVEPOINT undoes only the second", "900101 = 0.2 (kept), 900102 = 0.1 (undone)"],
    ["Clean-up", "DELETE the demo order; ON DELETE CASCADE removes its lines", "0 demo orders, 0 demo lines"],
  ], [2000, 4300, 3338]),
  bullet("**Atomicity** – demo 3: the valid first line is undone together with the failed one."),
  bullet("**Consistency** – CHECK and FOREIGN KEY constraints reject every invalid row, so a transaction can only move the database from one valid state to another."),
  bullet("**Isolation** – SQLite locks the database file for a writing transaction. Other connections see the old data until COMMIT (in the web app, a second browser does not see the new order before COMMIT)."),
  bullet("**Durability** – after COMMIT the change is in the file. It is still there after the app or DB Browser is closed and opened again."),
);

// 9. Research questions
ch.push(
  pageBreak(),
  h1("9. Research analysis"),
  h2("RQ1. Profit by market and category; losing sub-categories"),
  ...codeBlock(R["RQ1"].sql), ...resultTable("RQ1"),
  ...codeBlock(R["RQ1.2"].sql), ...resultTable("RQ1.2"),
  ...codeBlock(R["RQ1.3"].sql), ...resultTable("RQ1.3"),
  p([new TextRun({ text: "Relational algebra:", bold: true })], { spacing: { after: 60 } }), ...codeBlock(RA["RQ1"]),
  ...image("charts/rq1_profit_by_market.png", 600, "Figure 2. RQ1 – sales and profit by market and category"),
  p("**Findings.** APAC and the EU bring the most profit (436k and 373k). Canada is small but has the best margin (26.6%), and EMEA has the worst (5.4%). Technology and Office Supplies have a 14% margin. Furniture has only 6.9%, although its sales are higher than Office Supplies. The reason is **Tables**: this sub-category loses money in every big market (EU −21k, APAC −20k, US −17.7k, LATAM −12.3k)."),

  h2("RQ2. Discount level and profitability"),
  ...codeBlock(R["RQ2"].sql), ...resultTable("RQ2"),
  p([new TextRun({ text: "Relational algebra:", bold: true })], { spacing: { after: 60 } }), ...codeBlock(RA["RQ2"]),
  ...image("charts/rq2_discount_margin.png", 520, "Figure 3. RQ2 – profit margin by discount band"),
  p("**Findings.** The margin falls steadily as the discount grows: 25.3% with no discount, 9.9% at 11–20%, and it becomes negative above 20%. At 31–50%, 87% of the lines lose money. Above 50%, every line loses money (margin −111%). Discounts above 20% together lose about 815k, more than half of the total profit. **Recommendation:** limit discounts to 20%."),

  h2("RQ3. Sales and profit over time"),
  ...codeBlock(R["RQ3"].sql), ...resultTable("RQ3"),
  ...codeBlock(R["RQ3.2"].sql), ...resultTable("RQ3.2"),
  p([new TextRun({ text: "Relational algebra:", bold: true })], { spacing: { after: 60 } }), ...codeBlock(RA["RQ3"]),
  ...image("charts/rq3_sales_by_year.png", 520, "Figure 4. RQ3 – sales and profit per year"),
  p("**Findings.** Sales almost doubled from 2.26M (2011) to 4.30M (2014): +18.5%, +27.2% and +26.3% per year. Profit grew at the same speed, so the margin stayed stable (about 11–12%). Sales are seasonal: the second half of the year is much stronger, and November–December is about 2.5–3 times February."),

  h2("RQ4. Shipping for urgent orders"),
  ...codeBlock(R["RQ4"].sql), ...resultTable("RQ4", 12),
  p([new TextRun({ text: "Relational algebra:", bold: true })], { spacing: { after: 60 } }), ...codeBlock(RA["RQ4"]),
  ...image("charts/rq4_shipping_days.png", 560, "Figure 5. RQ4 – average shipping days by priority and ship mode"),
  p("**Findings.** Urgent orders are shipped fast: Critical orders never use Standard Class, and Same Day is really ≈ 0 days. Speed is expensive, though. Shipping costs 25–26% of sales for Critical orders by Same Day or First Class, against 6.6% for Medium / Standard Class. Low-priority orders always go by Standard Class and wait the longest (6.5 days)."),

  h2("RQ5. Customer segments and profit concentration"),
  ...codeBlock(R["RQ5"].sql), ...resultTable("RQ5"),
  ...codeBlock(R["RQ5.2"].sql), ...resultTable("RQ5.2"),
  p([new TextRun({ text: "Relational algebra:", bold: true })], { spacing: { after: 60 } }), ...codeBlock(RA["RQ5"]),
  ...image("charts/rq5_segments.png", 600, "Figure 6. RQ5 – profit by segment and by customer decile"),
  p("**Findings.** Consumer is the largest segment (818 customers, 51% of profit), but a single customer is worth about the same in every segment (≈ 8,000 sales, ≈ 16 orders). Profit is very concentrated: the top 10% of customers give 39.7% of all profit, and the top 30% give 81%. The bottom 20% of customers lose money (−157k), mostly because of high-discount orders (see RQ2)."),
);

// 10. Bonus app
ch.push(
  pageBreak(),
  h1("10. Bonus: web application"),
  p("`app/server.py` is a small web application that works directly on `superstore.db`. It uses only the Python standard library (http.server for the backend, sqlite3 for the database), so it runs without installing anything: `python3 app/server.py` → http://127.0.0.1:8000. All SQL uses parameters (no SQL injection), and the server listens only on localhost."),
  ...table(["Requirement", "How the app meets it"], [
    ["Frontend", "HTML pages: Dashboard, Orders, Research questions, Transaction demo"],
    ["Backend + database connection", "Python HTTP server; every page runs SQL on superstore.db"],
    ["Database operations", "SEARCH / FILTER (orders, dashboard), INSERT (new order + line), DELETE (order with CASCADE)"],
    ["Changes reach the database", "row counts before/after are shown, and the new order appears in Orders and in DB Browser"],
  ], [3000, 6638]),
  ...image("screenshots/01_dashboard.png", 470, "Figure 7. Dashboard – KPIs and charts with market/year filters"),
  ...image("screenshots/02_orders_search.png", 520, "Figure 8. Orders – search by customer, order code, country and year"),
  ...image("screenshots/04_research_questions.png", 520, "Figure 9. Research questions – RQ1–RQ5 are run live"),
  ...image("screenshots/06_transaction_commit.png", 520, "Figure 10. INSERT in one transaction – COMMIT (orders 25,754 → 25,755, order_item 51,290 → 51,291)"),
  ...image("screenshots/07_transaction_rollback.png", 520, "Figure 11. Simulated crash after the first INSERT – ROLLBACK, counts unchanged"),
  ...image("screenshots/08_delete_cascade.png", 520, "Figure 12. DELETE – the order is removed and ON DELETE CASCADE removes its lines"),
);

// 11. Conclusions
ch.push(
  pageBreak(),
  h1("11. Conclusions, limitations and future work"),
  h2("11.1 Main findings"),
  bullet("The business is growing fast (+90% sales in 4 years) with a stable margin of about 11–12%."),
  bullet("Large discounts are the main cause of losses: above 20% discount almost every line loses money."),
  bullet("Tables are the only loss-making sub-category, and they lose money in every large market."),
  bullet("APAC and EU are the most profitable markets; EMEA has a very low margin."),
  bullet("Fast shipping works, but it costs 3–4 times more (as a share of sales) than standard shipping."),
  bullet("10% of customers make 40% of the profit; keeping them matters more than the choice of segment."),
  h2("11.2 Limitations"),
  bullet("The data is a public teaching dataset (2011–2014). It is not current, and the profit values come from the source; we did not recalculate them."),
  bullet("Some codes in the source are not unique (Product ID, Order ID, Customer Name). We had to use composite natural keys, and a few products may really be the same item with two names."),
  bullet("There is no cost-of-goods or return data, so we cannot explain *why* a line lost money, only when (discount, sub-category)."),
  bullet("The region of a city is not always the same (the Vienna case), so region is kept per order."),
  bullet("SQLite does not support ANY/ALL or a division operator; we used equivalent rewrites."),
  h2("11.3 Future improvements"),
  bullet("Add a returns table and product cost to analyse the real causes of losses."),
  bullet("Add user accounts and roles to the web app, and UPDATE of order lines with an audit log."),
  bullet("Move to a client-server DBMS (PostgreSQL) for many concurrent users."),
  bullet("Forecast next year's sales from the monthly series (RQ3)."),
);

// 12. Team
ch.push(
  h1("12. Team contributions"),
  ...table(["Member", "Contribution"], [
    ["Yelarys Serzhanuly (250118013)", "Database build (raw_data import, tables, population), constraints demo, views and indexes, transactions and ACID, GitHub repository, bonus web application, final report assembly"],
    ["Alsu Sharafiyeva (250118002)", "ER diagram in Miro, keys of every table, functional dependencies, attribute closures, normalization 1NF → BCNF, anomalies"],
    ["Segizbay Agabek (250118006)", "Research questions RQ1–RQ5 and their SQL, relational algebra, charts, presentation slides"],
  ], [3200, 6438]),
  h2("Deliverables"),
  ...table(["Deliverable", "File"], [
    ["Database file", "superstore.db (rebuild: python3 build.py)"],
    ["ER diagram", "Miro board + docs/er_diagram.png"],
    ["SQL scripts", "sql/01_create_tables.sql … sql/06_views_indexes.sql"],
    ["Report", "docs/INF202_Final_Report.docx (this document)"],
    ["Presentation", "docs/INF202_Final_Presentation.pptx"],
    ["Bonus app", "app/server.py"],
  ], [3000, 6638]),
);

// ---------------------------------------------------------------- document
const doc = new Document({
  creator: "INF 202 team",
  title: "INF 202 Final Project – Global Superstore",
  styles: {
    default: { document: { run: { font: FONT, size: 21 } } },
    paragraphStyles: [
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 32, bold: true, color: "1B365D" }, paragraph: { spacing: { before: 360, after: 160 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 26, bold: true, color: "2B4C7E" }, paragraph: { spacing: { before: 280, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: "Heading3", name: "Heading 3", basedOn: "Normal", next: "Normal", quickFormat: true,
        run: { font: FONT, size: 22, bold: true, color: "333333" }, paragraph: { spacing: { before: 220, after: 80 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: {
    config: [
      { reference: "bul", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
      ...["num", "rq", "steps"].map(ref => ({ reference: ref, levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 300 } } } }] })),
    ],
  },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
      new TextRun({ text: "INF 202 Final Project – Global Superstore   |   ", size: 16, color: "888888" }),
      new TextRun({ children: [PageNumber.CURRENT], size: 16, color: "888888" })] })] }) },
    children: ch,
  }],
});

Packer.toBuffer(doc).then(buf => {
  const out = path.join(DOCS, "INF202_Final_Report.docx");
  fs.writeFileSync(out, buf);
  console.log("saved", out);
});
