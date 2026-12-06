const fs = require("fs");
const path = require("path");
const {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, ImageRun,
  HeadingLevel, AlignmentType, WidthType, ShadingType, BorderStyle, LevelFormat,
} = require("docx");

const ROOT = path.resolve(__dirname, "..");
const FONT = "Arial";
const W = 9638; // A4 text width with 2 cm margins (DXA)

const p = (text, opts = {}) =>
  new Paragraph({ spacing: { after: 120 }, ...opts, children: [].concat(text).map(t => typeof t === "string" ? new TextRun(t) : t) });
const b = (t) => new TextRun({ text: t, bold: true });
const code = (t) => new TextRun({ text: t, font: "Consolas", size: 20 });
const h1 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun(t)] });
const h2 = (t) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(t)] });
const bullet = (t) => new Paragraph({ numbering: { reference: "bul", level: 0 }, spacing: { after: 60 }, children: [].concat(t).map(x => typeof x === "string" ? new TextRun(x) : x) });
const num = (t) => new Paragraph({ numbering: { reference: "num", level: 0 }, spacing: { after: 80 }, children: [].concat(t).map(x => typeof x === "string" ? new TextRun(x) : x) });

const border = { style: BorderStyle.SINGLE, size: 4, color: "B0B7C3" };
const borders = { top: border, bottom: border, left: border, right: border };

function table(header, rows, widths) {
  const total = widths.reduce((a, c) => a + c, 0);
  const cell = (text, i, head) => new TableCell({
    width: { size: widths[i], type: WidthType.DXA },
    borders,
    shading: head ? { fill: "E8ECF4", type: ShadingType.CLEAR, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 100, right: 100 },
    children: [new Paragraph({ children: [new TextRun({ text: String(text), bold: head, size: 19 })] })],
  });
  return new Table({
    width: { size: total, type: WidthType.DXA },
    columnWidths: widths,
    rows: [
      new TableRow({ tableHeader: true, children: header.map((t, i) => cell(t, i, true)) }),
      ...rows.map(r => new TableRow({ children: r.map((t, i) => cell(t, i, false)) })),
    ],
  });
}
const gap = () => new Paragraph({ spacing: { after: 120 }, children: [] });

const er = fs.readFileSync(path.join(ROOT, "docs", "er_diagram.png"));
const erW = 640, erH = Math.round(640 * 1953 / 2621);

const children = [
  new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun("INF 202 Final Project - Progress Report")] }),
  p([b("Project: "), new TextRun("Global Superstore - relational database design and SQL-based sales analysis")]),
  p([b("Team: "), new TextRun("Segizbay Agabek (250118006), Alsu Sharafiyeva (250118002), Yelarys Serzhanuly (250118013)")]),
  p([b("Tools: "), new TextRun("SQLite 3, DB Browser for SQLite, Python (CSV import), Miro (ER diagram)")]),

  h1("1. Dataset"),
  p("We use the Global Superstore dataset (Kaggle, \"Global Super Store Dataset\", file Global_Superstore2.csv). It contains the order lines of an international retailer of office supplies, furniture and technology for 2011-2014."),
  table(["Property", "Value"], [
    ["Rows (order lines)", "51,290"],
    ["Columns", "24"],
    ["Period", "Jan 2011 - Dec 2014"],
    ["Distinct orders / customers / products", "25,754 / 1,590 / 10,768"],
    ["Geography", "147 countries, 7 markets, 13 region names"],
    ["Encoding", "Windows-1252 (converted to UTF-8 on import)"],
  ], [4200, 5438]),
  gap(),
  p("Every row is one product inside one order and repeats all order, customer, location and product information. This makes the file a good example of an unnormalized table with heavy redundancy."),

  h1("2. Research questions"),
  bullet([b("RQ1. "), new TextRun("Which markets and product categories bring the most profit, and which sub-categories lose money in which markets?")]),
  bullet([b("RQ2. "), new TextRun("How does the discount level affect profitability of an order line?")]),
  bullet([b("RQ3. "), new TextRun("How did sales, profit and number of orders change from 2011 to 2014, and is there seasonality by month?")]),
  bullet([b("RQ4. "), new TextRun("Do urgent (Critical/High) orders actually ship faster, and how much more does fast shipping cost relative to sales?")]),
  bullet([b("RQ5. "), new TextRun("Which customer segments are the most valuable, and how concentrated is profit among customers?")]),

  h1("3. Data analysis before design (functional dependency checks)"),
  p("Before designing tables we tested candidate functional dependencies directly on the data with GROUP BY ... HAVING COUNT(DISTINCT ...) > 1 queries. The results changed several design decisions:"),
  table(["Tested dependency", "Holds?", "Design consequence"], [
    ["Customer ID -> Customer Name, Segment", "Yes", "Customer table keyed by customer code"],
    ["Order ID -> order header", "No (659 codes reused)", "Order header identified by (Order ID, Customer, Order Date); surrogate order_id"],
    ["Product ID -> Product Name", "No (457 codes reused)", "Product identified by (Product ID, Product Name); surrogate product_id"],
    ["Sub-Category -> Category", "Yes", "Separate category and sub_category tables"],
    ["City, State, Country -> Region, Market", "No (Austria, Mongolia)", "region_id stored on the order, not on the city"],
    ["Region name -> Market", "No (\"Central\", \"South\")", "Region identified by (region_name, market_id)"],
    ["(Order, Product) unique", "No (38 duplicates)", "Order line keyed by Row ID, not by (order, product)"],
    ["City -> Postal Code", "No (US cities have many)", "postal_code stored on the order"],
  ], [3300, 2000, 4338]),
  gap(),

  h1("4. ER diagram"),
  p("The diagram below shows 14 entities with primary keys, foreign keys, alternate (unique) keys and cardinalities. ORDER_ITEM is the associative entity that resolves the many-to-many relationship between ORDERS and PRODUCT. The final version of the diagram is being redrawn in Miro, as required."),
  new Paragraph({ alignment: AlignmentType.CENTER, children: [new ImageRun({ type: "png", data: er, transformation: { width: erW, height: erH } })] }),

  h1("5. Relational schema"),
  table(["Table", "Primary key", "Foreign keys", "Alternate / unique keys"], [
    ["market", "market_id", "-", "market_name"],
    ["region", "region_id", "market_id -> market", "(region_name, market_id)"],
    ["country", "country_id", "-", "country_name"],
    ["state", "state_id", "country_id -> country", "(state_name, country_id)"],
    ["city", "city_id", "state_id -> state", "(city_name, state_id)"],
    ["segment", "segment_id", "-", "segment_name"],
    ["customer", "customer_id", "segment_id -> segment", "customer_code"],
    ["category", "category_id", "-", "category_name"],
    ["sub_category", "sub_category_id", "category_id -> category", "sub_category_name"],
    ["product", "product_id", "sub_category_id -> sub_category", "(product_code, product_name)"],
    ["ship_mode", "ship_mode_id", "-", "ship_mode_name"],
    ["order_priority", "priority_id", "-", "priority_name, priority_rank"],
    ["orders", "order_id", "customer, ship_mode, priority, city, region", "(order_code, customer_id, order_date)"],
    ["order_item", "row_id", "order_id -> orders, product_id -> product", "-"],
  ], [1700, 1700, 3238, 3000]),
  gap(),
  p([b("Supporting data: "), new TextRun("order_priority.priority_rank (Low=1 ... Critical=4) is added by the team only to sort priorities. All other values come from the dataset.")]),

  h1("6. Implementation status"),
  p("The database superstore.db is built by build.py, which imports the CSV unchanged into raw_data and then runs the SQL scripts:"),
  bullet([code("sql/01_create_tables.sql"), new TextRun(" - CREATE TABLE with PK, FK, UNIQUE, NOT NULL and CHECK constraints")]),
  bullet([code("sql/02_populate.sql"), new TextRun(" - INSERT ... SELECT DISTINCT from raw_data, date conversion to ISO, indexes and views")]),
  bullet([code("sql/03_constraints_demo.sql"), new TextRun(" - 7 statements that must fail (PK, UNIQUE, FK, CHECK, NOT NULL); all fail as expected")]),
  bullet([code("sql/04_queries.sql"), new TextRun(" - basic SQL, aggregation, joins, subqueries, set operations, division, research questions")]),
  gap(),
  table(["Table", "Rows", "Table", "Rows"], [
    ["raw_data", "51,290", "order_item", "51,290"],
    ["orders", "25,754", "product", "10,768"],
    ["city", "3,812", "customer", "1,590"],
    ["state", "1,119", "country", "147"],
    ["region", "18", "sub_category", "17"],
    ["market", "7", "segment / category / ship_mode / priority", "3 / 3 / 4 / 4"],
  ], [2400, 2419, 2400, 2419]),
  gap(),
  p([b("Verification: "), new TextRun("total sales (12,642,501.91) and profit (1,467,457.29) are identical in raw_data and in the normalized tables; PRAGMA foreign_key_check returns no violations; joining all tables back and comparing with raw_data using EXCEPT returns 0 rows, so the decomposition is lossless.")]),

  h1("7. Preliminary results"),
  h2("RQ1 - profit by market"),
  table(["Market", "Sales", "Profit", "Margin"], [
    ["APAC", "3,585,744", "436,000", "12.2%"],
    ["EU", "2,938,089", "372,830", "12.7%"],
    ["US", "2,297,201", "286,397", "12.5%"],
    ["LATAM", "2,164,605", "221,643", "10.2%"],
    ["Africa", "783,773", "88,872", "11.3%"],
    ["EMEA", "806,161", "43,898", "5.4%"],
    ["Canada", "66,928", "17,817", "26.6%"],
  ], [2400, 2419, 2400, 2419]),
  gap(),
  p("Tables is the only sub-category that loses money overall (-64,083), with losses in the EU, APAC, US and LATAM markets. Furniture has the lowest margin of the three categories (6.9% vs 14.0% for Technology)."),
  h2("RQ2 - discount vs profit"),
  table(["Discount", "Lines", "Margin", "Loss-making lines"], [
    ["0%", "29,009", "25.3%", "0.0%"],
    ["1-10%", "4,679", "17.2%", "19.3%"],
    ["11-20%", "6,274", "9.9%", "23.3%"],
    ["21-30%", "967", "-5.5%", "62.2%"],
    ["31-50%", "6,189", "-32.4%", "87.4%"],
    [">50%", "4,172", "-111.0%", "100.0%"],
  ], [2400, 2419, 2400, 2419]),
  gap(),
  p("Discounts above 20% make most order lines unprofitable; every line with a discount above 50% loses money."),

  h1("8. Next steps and task split"),
  table(["Team member", "Responsibility"], [
    ["Yelarys Serzhanuly", "Database implementation (build scripts, constraints, views, indexes, transactions), GitHub repository, bonus web application"],
    ["Alsu Sharafiyeva", "ER diagram in Miro, key types per table, functional dependencies, attribute closures, normalization 1NF -> BCNF"],
    ["Segizbay Agabek", "SQL analysis for RQ1-RQ5, relational algebra expressions, charts, presentation slides"],
  ], [2800, 6838]),
  gap(),
  bullet("Finish relational algebra expressions and query result screenshots for the documentation."),
  bullet("Write the normalization section (1NF, 2NF, 3NF, BCNF) with anomalies and decomposition steps."),
  bullet("Add transaction (COMMIT / ROLLBACK) demonstration and build the bonus web application on the same database."),
  bullet("Prepare the final report and a 10-minute presentation with all three members speaking."),
];

const doc = new Document({
  creator: "INF 202 Team",
  title: "INF 202 Final Project - Progress Report",
  styles: {
    default: { document: { run: { font: FONT, size: 22 } } },
    paragraphStyles: [
      { id: "Title", name: "Title", basedOn: "Normal", next: "Normal", run: { font: FONT, size: 36, bold: true, color: "1F3864" }, paragraph: { spacing: { before: 0, after: 240 }, keepNext: true } },
      { id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 28, bold: true, color: "1F3864" }, paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, outlineLevel: 0 } },
      { id: "Heading2", name: "Heading 2", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, size: 24, bold: true, color: "2E5597" }, paragraph: { spacing: { before: 200, after: 100 }, keepNext: true, outlineLevel: 1 } },
    ],
  },
  numbering: {
    config: [
      { reference: "bul", levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
      { reference: "num", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 540, hanging: 270 } } } }] },
    ],
  },
  sections: [{
    properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } },
    children,
  }],
});

Packer.toBuffer(doc).then(buf => {
  const out = path.join(ROOT, "docs", "Progress_Report.docx");
  fs.writeFileSync(out, buf);
  console.log("wrote", out);
});
