// Builds docs/INF202_Final_Presentation.pptx (10-minute defense, 13 slides)
// Usage: python3 tools/run_queries.py && node tools/presentation.js
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const { applyTheme } = require("./apply_theme.js");

const ROOT = path.resolve(__dirname, "..");
const DOCS = path.join(ROOT, "docs");
const OUT = path.join(DOCS, "INF202_Final_Presentation.pptx");
const R = Object.fromEntries(JSON.parse(fs.readFileSync(path.join(DOCS, "results", "query_results.json"), "utf8")).map(r => [r.label, r]));

const THEME = {
  name: "Superstore Teal",
  headFontFace: "Cambria",
  bodyFontFace: "Calibri",
  colors: {
    dk1: "1F2A2E", lt1: "FFFFFF", dk2: "0F3D3E", lt2: "EEF4F3",
    accent1: "1B7A78", accent2: "F2A541", accent3: "C8553D", accent4: "5FA8A6",
    accent5: "8AA29E", accent6: "3D5A5B", hlink: "1B7A78", folHlink: "3D5A5B",
  },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_16x9"; // 10 x 5.625 in
pres.title = "INF 202 Final Project – Global Superstore";
pres.author = "Segizbay Agabek, Alsu Sharafiyeva, Yelarys Serzhanuly";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;

// ---------------------------------------------------------------- layouts
pres.defineSlideMaster({
  title: "DARK",
  background: { color: HEX.dk2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.6, y: 1.5, w: 8.8, h: 1.3, fontSize: 40, bold: true, color: C.background1, valign: "bottom", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "body", type: "body", x: 0.6, y: 2.95, w: 8.8, h: 1.6, fontSize: 18, color: "CADFDD", valign: "top", margin: 0 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: HEX.lt1 },
  margin: [0.5, 0.5, 0.5, 0.5],
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.3, w: 9.0, h: 0.75, fontSize: 30, bold: true, color: C.text2, valign: "middle", margin: 0 }, text: "" } },
    { text: { text: "INF 202 · Global Superstore", options: { x: 0.5, y: 5.25, w: 5, h: 0.25, fontSize: 9, color: "7A8C8B", margin: 0 } } },
  ],
  slideNumber: { x: 9.0, y: 5.22, w: 0.5, h: 0.3, fontSize: 9, color: "7A8C8B", align: "right" },
});

// ---------------------------------------------------------------- helpers
const T = (slide, text, o) => slide.addText(text, { isTextBox: true, margin: 0, valign: "top", fontSize: 14, color: C.text1, ...o });
function card(slide, x, y, w, h, name, fill = C.background2) {
  slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x, y, w, h, fill: { color: fill }, line: { color: fill }, rectRadius: 0.08, objectName: name });
}
function stat(slide, x, y, w, big, label, color = C.accent1) {
  T(slide, big, { x, y, w, h: 0.65, fontSize: 32, bold: true, color, fontFace: THEME.headFontFace });
  T(slide, label, { x, y: y + 0.68, w, h: 0.5, fontSize: 12, color: "4A5A5C" });
}
function badge(slide, x, y, text, fill = C.accent1) {
  slide.addShape(pres.shapes.OVAL, { x, y, w: 0.42, h: 0.42, fill: { color: fill }, line: { color: fill } });
  T(slide, text, { x, y, w: 0.42, h: 0.42, fontSize: 13, bold: true, color: C.background1, align: "center", valign: "middle" });
}
const axis = () => ({
  catAxisLabelColor: "4A5A5C", valAxisLabelColor: "4A5A5C",
  catAxisLabelFontFace: "+mn-lt", valAxisLabelFontFace: "+mn-lt",
  catAxisLabelFontSize: 10, valAxisLabelFontSize: 9,
  dataLabelFontFace: "+mn-lt", dataLabelFontSize: 9, dataLabelColor: "1F2A2E",
  titleFontFace: "+mn-lt", titleFontSize: 12, titleColor: "1F2A2E",
  valGridLine: { color: "DDE5E4", size: 0.5 }, catGridLine: { style: "none" },
});
const add = (section, master = "CONTENT") => pres.addSlide({ masterName: master, sectionTitle: section });

// ================================================================ slides
// 1. Title ------------------------------------------------------------
pres.addSection({ title: "Introduction" });
let s = add("Introduction", "DARK");
s.addText("Global Superstore Database", { placeholder: "title" });
s.addText([
  { text: "From one flat CSV to a normalized SQLite database and five business answers", options: { breakLine: true } },
  { text: " ", options: { breakLine: true, fontSize: 10 } },
  { text: "Segizbay Agabek · Alsu Sharafiyeva · Yelarys Serzhanuly", options: { fontSize: 15, color: HEX.accent2 } },
], { placeholder: "body" });
T(s, "INF 202 – Database Management Systems 1 · Final project · SDU 2026", { x: 0.6, y: 4.9, w: 8.8, h: 0.3, fontSize: 11, color: "9DBDBA" });
s.addNotes("Speaker: Yelarys (0:00–0:20). Introduce the team and the topic: we took the Global Superstore sales data and turned it into a relational database, then used SQL to answer five business questions.");

// 2. Dataset ------------------------------------------------------------
s = add("Introduction");
s.addText("The dataset: 4 years of global retail orders", { placeholder: "title" });
stat(s, 0.5, 1.3, 2.1, "51,290", "order lines (rows)");
stat(s, 2.75, 1.3, 2.1, "24", "columns in the CSV");
stat(s, 5.0, 1.3, 2.1, "147", "countries, 7 markets");
stat(s, 7.25, 1.3, 2.2, "2011–14", "order dates", C.accent3);
card(s, 0.5, 2.85, 9.0, 2.1, "domainCard");
T(s, "Domain", { x: 0.75, y: 3.0, w: 2, h: 0.35, fontSize: 16, bold: true, color: C.text2 });
T(s, [
  { text: "International retailer of office supplies, furniture and technology (Kaggle, Global_Superstore2.csv).", options: { breakLine: true } },
  { text: "One row = one product line of one order: customer, product, address, shipping and money (sales, discount, profit, shipping cost).", options: { breakLine: true } },
  { text: "Problem: everything is repeated in one table – a customer's name and segment are copied up to 97 times.", options: {} },
], { x: 0.75, y: 3.4, w: 8.5, h: 1.45, fontSize: 14, paraSpaceAfter: 6 });
s.addNotes("Speaker: Yelarys (0:20–1:00). Dataset size is above the requirement (10,000 rows, 10 columns). Explain that the CSV is flat and full of repeated data, which is why we need a relational design.");

// 3. Research questions ----------------------------------------------
s = add("Introduction");
s.addText("Five research questions", { placeholder: "title" });
const rqs = [
  ["RQ1", "Which markets and categories bring the most profit, and what loses money?"],
  ["RQ2", "How does the discount level affect profitability?"],
  ["RQ3", "How did sales and profit change over time?"],
  ["RQ4", "Is shipping fast and cost-efficient for urgent orders?"],
  ["RQ5", "Which customer segments are most valuable, and how concentrated is profit?"],
];
rqs.forEach(([k, q], i) => {
  const y = 1.25 + i * 0.78;
  card(s, 0.5, y, 9.0, 0.64, "rq" + (i + 1));
  T(s, k, { x: 0.7, y: y + 0.12, w: 0.8, h: 0.4, fontSize: 16, bold: true, color: C.accent1, fontFace: THEME.headFontFace, valign: "middle" });
  T(s, q, { x: 1.55, y: y + 0.12, w: 7.8, h: 0.4, fontSize: 15, valign: "middle" });
});
s.addNotes("Speaker: Agabek (1:00–1:30). Each question needs joins over several tables plus grouping; RQ3 and RQ5 also use window functions.");

// 4. Transformation --------------------------------------------------
pres.addSection({ title: "Design" });
s = add("Design");
s.addText("From raw_data to 14 related tables", { placeholder: "title" });
const steps = [
  ["1", "Import", "CSV → raw_data\n51,290 rows, 24 TEXT columns, unchanged"],
  ["2", "Create", "14 tables with PK, FK, UNIQUE, CHECK, NOT NULL"],
  ["3", "Populate", "INSERT … SELECT DISTINCT in one transaction; dates → ISO"],
  ["4", "Verify", "join back = raw_data (0 rows lost), 0 FK violations"],
];
steps.forEach(([n, h, d], i) => {
  const x = 0.5 + i * 2.3;
  card(s, x, 1.3, 2.1, 2.05, "step" + n);
  badge(s, x + 0.2, 1.45, n, i === 3 ? C.accent3 : C.accent1);
  T(s, h, { x: x + 0.75, y: 1.5, w: 1.3, h: 0.35, fontSize: 16, bold: true, color: C.text2 });
  T(s, d, { x: x + 0.2, y: 2.05, w: 1.75, h: 1.2, fontSize: 12 });
});
T(s, [
  { text: "Tables: ", options: { bold: true } },
  { text: "market, region, country, state, city, segment, customer, category, sub_category, product, ship_mode, order_priority, orders, order_item (+ raw_data)", options: {} },
], { x: 0.5, y: 3.6, w: 9.0, h: 0.6, fontSize: 13 });
T(s, [
  { text: "Only added data: ", options: { bold: true, color: C.accent3 } },
  { text: "priority_rank (Low = 1 … Critical = 4), marked as team supporting data so priorities can be sorted.", options: {} },
], { x: 0.5, y: 4.3, w: 9.0, h: 0.6, fontSize: 13 });
s.addNotes("Speaker: Yelarys (1:30–2:30). python3 build.py does it all. Show DB Browser: raw_data next to the final tables. Mention the lossless check E6 returns 0 rows.");

// 5. ERD -------------------------------------------------------------
s = add("Design");
s.addText("ER diagram (Miro)", { placeholder: "title" });
s.addImage({ path: path.join(DOCS, "er_diagram.png"), x: 0.5, y: 1.15, w: 5.3, h: 5.3 * 1953 / 2622, altText: "ER diagram of 14 entities" });
card(s, 6.1, 1.15, 3.4, 3.95, "erdNotes");
T(s, [
  { text: "1 : N", options: { bold: true, color: C.accent1, breakLine: true } },
  { text: "market → region, country → state → city, segment → customer, category → sub_category → product, customer → orders", options: { breakLine: true } },
  { text: " ", options: { breakLine: true, fontSize: 6 } },
  { text: "M : N", options: { bold: true, color: C.accent1, breakLine: true } },
  { text: "orders ↔ product through the associative table order_item", options: { breakLine: true } },
  { text: " ", options: { breakLine: true, fontSize: 6 } },
  { text: "No real ternary", options: { bold: true, color: C.accent3, breakLine: true } },
  { text: "each order has exactly one customer, so customer–order–product reduces to two binary relationships", options: {} },
], { x: 6.3, y: 1.3, w: 3.05, h: 3.7, fontSize: 12 });
s.addNotes("Speaker: Alsu (2:30–3:30). Walk through the diagram in Miro. Explain cardinalities and why order_item is the associative table. We checked for a ternary relationship and explain why there is none instead of inventing one.");

// 6. Keys ------------------------------------------------------------
s = add("Design");
s.addText("Keys: the data decided them", { placeholder: "title" });
const keyRows = [
  ["Expected FD", "Broken by", "So the key is"],
  ["Product ID → Product Name", "457 codes", "(product_code, product_name)"],
  ["Order ID → Customer", "659 codes", "(order_code, customer_id, order_date)"],
  ["City → State", "146 cities", "(city_name, state_id)"],
  ["Region → Market", "3 regions", "(region_name, market_id)"],
  ["Customer Name → ID", "795 names", "customer_code (natural key)"],
];
s.addTable(keyRows.map((r, i) => r.map(t => ({ text: t, options: { bold: i === 0, color: i === 0 ? C.background1 : C.text1, fill: { color: i === 0 ? HEX.accent1 : (i % 2 ? HEX.lt1 : HEX.lt2) } } }))), {
  x: 0.5, y: 1.2, w: 5.9, colW: [2.1, 1.1, 2.7], fontSize: 11, fontFace: THEME.bodyFontFace, border: { type: "solid", pt: 0.5, color: "C9D6D4" }, rowH: 0.42, valign: "middle",
});
card(s, 6.7, 1.2, 2.8, 2.52, "keyTypes");
T(s, [
  { text: "Key types used", options: { bold: true, fontSize: 15, color: C.text2, breakLine: true } },
  { text: "Surrogate PK: every *_id", options: { bullet: true, breakLine: true } },
  { text: "Natural: customer_code, Row ID", options: { bullet: true, breakLine: true } },
  { text: "Alternate: every natural key as UNIQUE", options: { bullet: true, breakLine: true } },
  { text: "Composite: the alternate keys on the left", options: { bullet: true, breakLine: true } },
  { text: "Superkey: any set containing a candidate key", options: { bullet: true } },
], { x: 6.9, y: 1.3, w: 2.45, h: 2.35, fontSize: 11, paraSpaceAfter: 2 });
s.addNotes("Speaker: Alsu (3:30–4:15). We tested each dependency with GROUP BY … HAVING COUNT(DISTINCT) > 1. Where it failed, the natural key had to be composite. We used integer surrogate PKs for short joins and kept every natural key as UNIQUE. The full key table for all 14 tables is in the report.");

// 7. Normalization ----------------------------------------------------
s = add("Design");
s.addText("Normalization: 1NF → BCNF", { placeholder: "title" });
const nf = [
  ["1NF", "raw_data: atomic values, key Row ID. Dates made ISO."],
  ["2NF", "Remove partial deps of the order line: order part → orders, product part → product."],
  ["3NF", "Remove transitive chains: customer → segment, sub-category → category, city → state → country."],
  ["BCNF", "Every determinant in all 14 tables is a candidate key."],
];
nf.forEach(([k, d], i) => {
  const x = 0.5 + i * 2.3;
  card(s, x, 1.2, 2.1, 2.0, "nf" + k, i === 3 ? HEX.dk2 : HEX.lt2);
  T(s, k, { x: x + 0.2, y: 1.32, w: 1.7, h: 0.5, fontSize: 22, bold: true, fontFace: THEME.headFontFace, color: i === 3 ? C.accent2 : C.accent1 });
  T(s, d, { x: x + 0.2, y: 1.85, w: 1.75, h: 1.3, fontSize: 12, color: i === 3 ? C.background1 : C.text1 });
});
T(s, "Anomalies removed", { x: 0.5, y: 3.45, w: 9, h: 0.35, fontSize: 16, bold: true, color: C.text2 });
T(s, [
  { text: "Update: ", options: { bold: true } }, { text: "a segment change was up to 97 row updates → now 1.", options: { breakLine: true } },
  { text: "Insertion: ", options: { bold: true } }, { text: "a product could not exist without an order → now it can.", options: { breakLine: true } },
  { text: "Deletion: ", options: { bold: true } }, { text: "1,565 products appear in one row only; deleting that line lost the product → not any more.", options: {} },
], { x: 0.5, y: 3.85, w: 9, h: 1.2, fontSize: 13, paraSpaceAfter: 4 });
s.addNotes("Speaker: Alsu (4:15–5:00). Closure example: {Order ID, Customer ID, Order Date}+ gives every order attribute, so it is a candidate key of orders. {Customer ID}+ = {Customer ID, Name, Segment} only. Full FD list and closures are in the report, section 6.");

// 8. SQL coverage -----------------------------------------------------
pres.addSection({ title: "SQL and findings" });
s = add("SQL and findings");
s.addText("SQL and relational algebra we used", { placeholder: "title" });
const sqlCards = [
  ["Basic", "SELECT, WHERE, ORDER BY, DISTINCT, LIKE"],
  ["Aggregation", "COUNT, SUM, AVG, MIN, MAX, GROUP BY, HAVING"],
  ["Joins", "INNER, LEFT, CROSS (×), self join"],
  ["Subqueries", "IN, EXISTS, NOT EXISTS, correlated, ANY/ALL via MIN/MAX"],
  ["Sets", "UNION, INTERSECT, EXCEPT"],
  ["Other", "views, 6 indexes, window LAG / NTILE, transactions"],
];
sqlCards.forEach(([h, d], i) => {
  const x = 0.5 + (i % 3) * 2.05, y = 1.2 + Math.floor(i / 3) * 1.25;
  card(s, x, y, 1.9, 1.1, "sql" + i);
  T(s, h, { x: x + 0.15, y: y + 0.1, w: 1.6, h: 0.3, fontSize: 13, bold: true, color: C.accent1 });
  T(s, d, { x: x + 0.15, y: y + 0.42, w: 1.65, h: 0.65, fontSize: 11 });
});
card(s, 6.75, 1.2, 2.75, 2.35, "division", HEX.dk2);
T(s, [
  { text: "Division ÷", options: { bold: true, fontSize: 14, color: C.accent2, breakLine: true } },
  { text: "Customers who bought from every category:", options: { breakLine: true, fontSize: 11 } },
  { text: "π cust,cat(Purchases) ÷ π cat(Category)", options: { breakLine: true, fontSize: 11, fontFace: "Courier New" } },
  { text: "SQL: double NOT EXISTS → 1,352 customers", options: { fontSize: 11 } },
], { x: 6.9, y: 1.32, w: 2.5, h: 2.15, color: C.background1, paraSpaceAfter: 4 });
T(s, [
  { text: "Example: ", options: { bold: true } },
  { text: "INTERSECT shows 1,256 of 1,590 customers bought in both 2011 and 2014; EXCEPT shows every sub-category sold in the EU is also sold in Africa.", options: {} },
], { x: 0.5, y: 3.8, w: 9, h: 0.8, fontSize: 13 });
s.addNotes("Speaker: Agabek (5:00–5:45). All queries are in sql/04_queries.sql, each with relational algebra in the report. Live demo: run E4 (division) in DB Browser. SQLite has no ANY/ALL, so x > ALL(S) is written as x > MAX(S).");

// 9. RQ1 + RQ2 --------------------------------------------------------
s = add("SQL and findings");
s.addText("Discounts and Tables destroy profit", { placeholder: "title" });
const rq1 = R["RQ1.2"].rows;
s.addChart(pres.charts.BAR, [{ name: "Margin %", labels: rq1.map(r => r[0]), values: rq1.map(r => r[3]) }], {
  x: 0.5, y: 1.15, w: 4.3, h: 3.0, barDir: "bar", showTitle: true, title: "RQ1 · margin by category, %", dataLabelFormatCode: "0.0",
  showValue: true, dataLabelPosition: "outEnd", chartColors: [HEX.accent1], showLegend: false, valAxisHidden: true, ...axis(),
});
const rq2 = R["RQ2"].rows;
s.addChart(pres.charts.BAR, [{ name: "Margin %", labels: rq2.map(r => r[0]), values: rq2.map(r => r[4]) }], {
  x: 5.2, y: 1.15, w: 4.3, h: 3.0, barDir: "col", showTitle: true, title: "RQ2 · margin by discount band, %", dataLabelFormatCode: "0.0",
  showValue: true, dataLabelPosition: "outEnd", chartColors: [HEX.accent1, HEX.accent1, HEX.accent1, HEX.accent3, HEX.accent3, HEX.accent3],
  showLegend: false, ...axis(),
});
T(s, [
  { text: "Furniture has only 6.9% margin: Tables lose money in EU, APAC, US and LATAM. ", options: {} },
  { text: "Above 20% discount almost every line loses money (−815k in total). Cap discounts at 20%.", options: { bold: true, color: C.accent3 } },
], { x: 0.5, y: 4.35, w: 9, h: 0.75, fontSize: 13 });
s.addNotes("Speaker: Agabek (5:45–6:45). RQ1: APAC and EU give the most profit; Canada has the best margin (26.6%), EMEA the worst (5.4%). RQ2: margin 25.3% with no discount, negative above 20%, −111% above 50%.");

// 10. RQ3 + RQ4 -------------------------------------------------------
s = add("SQL and findings");
s.addText("Fast growth; fast shipping costs a lot", { placeholder: "title" });
const rq3 = R["RQ3"].rows;
s.addChart(pres.charts.BAR, [{ name: "Sales, $M", labels: rq3.map(r => r[0]), values: rq3.map(r => Math.round(r[2] / 1e4) / 100) }], {
  x: 0.5, y: 1.15, w: 4.3, h: 3.0, barDir: "col", showTitle: true, title: "RQ3 · sales per year, $M", dataLabelFormatCode: "0.00",
  showValue: true, dataLabelPosition: "outEnd", chartColors: [HEX.accent1], showLegend: false, valAxisHidden: true, ...axis(),
});
const rq4 = R["RQ4"].rows.filter(r => r[0] === "Critical" || (r[0] === "Medium" && r[1] === "Standard Class"));
s.addChart(pres.charts.BAR, [{ name: "Shipping cost, % of sales", labels: rq4.map(r => `${r[0]} · ${r[1]}`), values: rq4.map(r => r[4]) }], {
  x: 5.2, y: 1.15, w: 4.3, h: 3.0, barDir: "bar", showTitle: true, title: "RQ4 · shipping cost, % of sales", dataLabelFormatCode: "0.0",
  showValue: true, dataLabelPosition: "outEnd", chartColors: [HEX.accent3, HEX.accent3, HEX.accent3, HEX.accent1], showLegend: false, valAxisHidden: true, ...axis(),
});
T(s, [
  { text: "Sales grew from 2.26M to 4.30M (+18%, +27%, +26% a year) with a stable margin; Nov–Dec is the peak. ", options: {} },
  { text: "Critical orders ship in 0–2 days but shipping eats 21–26% of sales, against 6.6% for Medium / Standard.", options: { bold: true } },
], { x: 0.5, y: 4.35, w: 9, h: 0.75, fontSize: 13 });
s.addNotes("Speaker: Agabek (6:45–7:30). RQ3 uses the window function LAG for year-over-year growth. RQ4 joins orders, order_item, order_priority and ship_mode; Critical never goes by Standard Class.");

// 11. RQ5 -------------------------------------------------------------
s = add("SQL and findings");
s.addText("10% of customers make 40% of profit", { placeholder: "title" });
const rq5 = R["RQ5.2"].rows;
s.addChart(pres.charts.BAR, [{ name: "Share of profit, %", labels: rq5.map(r => "D" + r[0]), values: rq5.map(r => r[3]) }], {
  x: 0.5, y: 1.15, w: 5.6, h: 3.6, barDir: "col", showTitle: true, title: "RQ5 · share of total profit by customer decile (NTILE), %", dataLabelFormatCode: "0.0",
  showValue: true, dataLabelPosition: "outEnd", chartColors: rq5.map(r => r[3] < 0 ? HEX.accent3 : (r[0] === 1 ? HEX.accent2 : HEX.accent1)),
  showLegend: false, valAxisHidden: true, ...axis(),
});
card(s, 6.4, 1.15, 3.1, 3.6, "rq5Notes");
stat(s, 6.6, 1.3, 2.8, "39.7%", "of profit from the top 10% of customers", C.accent2);
stat(s, 6.6, 2.45, 2.8, "≈ 8,000 $", "sales per customer in every segment");
stat(s, 6.6, 3.6, 2.8, "−157k", "lost by the bottom 20%", C.accent3);
s.addNotes("Speaker: Agabek (7:30–8:00). Consumer is the biggest segment (51% of profit), but one customer is worth about the same in every segment. Profit is concentrated: keep the top customers, fix the discount policy for the bottom ones.");

// 12. Transactions + app ---------------------------------------------
pres.addSection({ title: "Demo and conclusion" });
s = add("Demo and conclusion");
s.addText("Transactions and the bonus web app", { placeholder: "title" });
s.addImage({ path: path.join(DOCS, "screenshots", "06_transaction_commit.png"), x: 4.3, y: 1.15, w: 5.2, h: 3.25, sizing: { type: "crop", w: 5.2, h: 3.25 }, altText: "Transaction demo page after COMMIT" });
T(s, [
  { text: "ACID in sql/05_transactions.sql", options: { bold: true, color: C.text2, fontSize: 15, breakLine: true } },
  { text: "COMMIT: order + 2 lines saved together", options: { bullet: true, breakLine: true } },
  { text: "ROLLBACK after CHECK error: nothing saved", options: { bullet: true, breakLine: true } },
  { text: "SAVEPOINT: undo only one step", options: { bullet: true, breakLine: true } },
  { text: " ", options: { breakLine: true, fontSize: 6 } },
  { text: "Web app (python3 app/server.py)", options: { bold: true, color: C.text2, fontSize: 15, breakLine: true } },
  { text: "Search and filter orders, dashboard", options: { bullet: true, breakLine: true } },
  { text: "INSERT order in one transaction", options: { bullet: true, breakLine: true } },
  { text: "DELETE with ON DELETE CASCADE", options: { bullet: true } },
], { x: 0.5, y: 1.2, w: 3.6, h: 3.5, fontSize: 13, paraSpaceAfter: 3 });
T(s, "Counts before/after: orders 25,754 → 25,755, order_item 51,290 → 51,291", { x: 4.3, y: 4.5, w: 5.2, h: 0.4, fontSize: 11, color: "4A5A5C" });
s.addNotes("Speaker: Yelarys (8:00–9:15). Live demo: add an order in the app, open DB Browser and show the new row; tick 'simulate crash' to show ROLLBACK; delete the order and show CASCADE removed its lines. The app uses only the Python standard library and parameterized SQL.");

// 13. Conclusion -------------------------------------------------------
s = add("Demo and conclusion", "DARK");
s.addText("Conclusions", { placeholder: "title" });
s.addText([
  { text: "Flat CSV → 14 BCNF tables, lossless, with all constraints working", options: { bullet: true, breakLine: true } },
  { text: "Cap discounts at 20%, fix Tables pricing, keep the top 10% of customers", options: { bullet: true, breakLine: true } },
  { text: "Limits: 2011–2014 teaching data, no product cost or returns", options: { bullet: true, breakLine: true } },
  { text: "Next: returns table, user roles in the app, PostgreSQL", options: { bullet: true } },
], { placeholder: "body" });
T(s, "Thank you! Questions?", { x: 0.6, y: 4.75, w: 8.8, h: 0.45, fontSize: 20, bold: true, color: C.accent2, fontFace: THEME.headFontFace });
s.addNotes("Speaker: Yelarys (9:15–10:00). Summarize, then invite questions. Everyone answers questions about their own part.");

// ---------------------------------------------------------------- write
pres.writeFile({ fileName: OUT }).then(async () => {
  await applyTheme(OUT, THEME);
  console.log("saved", OUT);
});
