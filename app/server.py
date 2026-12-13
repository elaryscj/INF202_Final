"""Global Superstore web app (INF 202 Final Project, bonus part).

Standard library only (http.server + sqlite3). Run from the project folder:

    python3 build.py          # once, creates superstore.db
    python3 app/server.py     # then open http://127.0.0.1:8000

Pages
  /            dashboard with filters (market, year), KPIs and charts
  /orders      order search; /order?id=N shows one order with its lines
  /queries     research questions RQ1-RQ5: the SQL and its live result
  /transaction add an order in ONE transaction (COMMIT or ROLLBACK),
               delete it again (ON DELETE CASCADE removes its lines)
"""
import html
import sqlite3
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "superstore.db"
HOST, PORT = "127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 8000
DEMO_PREFIX = "WEB-"          # order_code prefix of orders created through the app


def connect():
    con = sqlite3.connect(DB_PATH, isolation_level=None)   # we write BEGIN/COMMIT ourselves
    con.execute("PRAGMA foreign_keys = ON")
    return con


def esc(x):
    return html.escape("" if x is None else str(x))


def fmt(v):
    if isinstance(v, float):
        return f"{v:,.2f}"
    if isinstance(v, int):
        return f"{v:,}"
    return esc(v)


def money(v):
    return ("-" if v < 0 else "") + f"${abs(v):,.0f}" if v is not None else "-"


# ---------------------------------------------------------------- layout
CSS = """
*{box-sizing:border-box}body{margin:0;font:15px/1.45 -apple-system,Segoe UI,Roboto,sans-serif;color:#1a202c;background:#f4f6f8}
header{background:#1a365d;color:#fff;padding:14px 28px;display:flex;gap:28px;align-items:center}
header b{font-size:17px}header a{color:#cbd5e0;text-decoration:none}header a.on,header a:hover{color:#fff}
main{max-width:1180px;margin:0 auto;padding:24px 28px}
h1{font-size:22px;margin:0 0 16px}h2{font-size:17px;margin:0 0 10px}
.card{background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:18px;margin-bottom:18px}
.grid{display:grid;gap:18px;grid-template-columns:1fr 1fr}
.kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:14px;margin-bottom:18px}
.kpi{background:#fff;border:1px solid #e2e8f0;border-radius:8px;padding:14px}
.kpi span{display:block;color:#718096;font-size:12px;text-transform:uppercase;letter-spacing:.04em}
.kpi b{font-size:22px}
table{border-collapse:collapse;width:100%;font-size:14px}
th,td{padding:6px 10px;border-bottom:1px solid #edf2f7;text-align:left}th{background:#f7fafc;font-weight:600}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums}
.neg{color:#c53030}form.inline{display:flex;gap:10px;flex-wrap:wrap;align-items:end}
label{font-size:13px;color:#4a5568;display:flex;flex-direction:column;gap:3px}
input,select,button{font:inherit;padding:6px 9px;border:1px solid #cbd5e0;border-radius:6px;background:#fff}
button{background:#2b6cb0;color:#fff;border-color:#2b6cb0;cursor:pointer}button.danger{background:#c53030;border-color:#c53030}
pre{background:#1a202c;color:#e2e8f0;padding:12px;border-radius:6px;overflow:auto;font-size:13px}
.log{font-family:ui-monospace,Menlo,monospace;font-size:13px;background:#f7fafc;border:1px solid #e2e8f0;border-radius:6px;padding:10px}
.log div.ok{color:#276749}.log div.err{color:#c53030}.log div.tx{color:#2b6cb0;font-weight:600}
.muted{color:#718096}a{color:#2b6cb0}.pager{display:flex;gap:12px;margin-top:10px}
"""

NAV = [("/", "Dashboard"), ("/orders", "Orders"), ("/queries", "Research questions"),
       ("/transaction", "Transaction demo")]


def page(title, body, path="/"):
    nav = "".join(f'<a href="{u}" class="{"on" if u == path else ""}">{n}</a>' for u, n in NAV)
    return (f"<!DOCTYPE html><html lang=en><head><meta charset=utf-8><title>{esc(title)} · Superstore</title>"
            f"<link rel=icon href='data:,'><meta name=viewport content='width=device-width,initial-scale=1'><style>{CSS}</style></head>"
            f"<body><header><b>Global Superstore DB</b>{nav}</header><main>{body}</main></body></html>")


def table(cols, rows, numeric=None):
    numeric = numeric if numeric is not None else {
        i for i in range(len(cols)) if rows and all(isinstance(r[i], (int, float)) or r[i] is None for r in rows)}
    head = "".join(f'<th class="{"n" if i in numeric else ""}">{esc(c)}</th>' for i, c in enumerate(cols))
    body = ""
    for r in rows:
        tds = ""
        for i, v in enumerate(r):
            cls = ("n" if i in numeric else "") + (" neg" if isinstance(v, (int, float)) and v < 0 else "")
            tds += f'<td class="{cls}">{fmt(v)}</td>'
        body += f"<tr>{tds}</tr>"
    return f"<table><tr>{head}</tr>{body or '<tr><td colspan=99 class=muted>No rows</td></tr>'}</table>"


def bar_chart(rows, value_fmt=money):
    """Horizontal SVG bar chart; rows = [(label, value)], negatives drawn in red."""
    if not rows:
        return "<p class=muted>No data</p>"
    w, lw, bh, gap = 520, 140, 22, 6
    vmax = max(max(v for _, v in rows), 0)
    vmin = min(min(v for _, v in rows), 0)
    span = (vmax - vmin) or 1
    zero = lw + (0 - vmin) / span * (w - lw - 70)
    h = len(rows) * (bh + gap)
    out = [f'<svg viewBox="0 0 {w} {h}" width="100%" role="img">']
    for i, (label, v) in enumerate(rows):
        y = i * (bh + gap)
        x1 = lw + (min(v, 0) - vmin) / span * (w - lw - 70)
        bw = abs(v) / span * (w - lw - 70)
        color = "#c53030" if v < 0 else "#2b6cb0"
        out.append(f'<text x="{lw - 8}" y="{y + 15}" text-anchor="end" font-size="12">{esc(label)}</text>'
                   f'<rect x="{x1:.1f}" y="{y}" width="{max(bw, 1):.1f}" height="{bh}" rx="3" fill="{color}"/>'
                   f'<text x="{x1 + bw + 5:.1f}" y="{y + 15}" font-size="11" fill="#4a5568">{value_fmt(v)}</text>')
    out.append(f'<line x1="{zero:.1f}" x2="{zero:.1f}" y1="0" y2="{h}" stroke="#a0aec0"/></svg>')
    return "".join(out)


# ---------------------------------------------------------------- pages
def dashboard(con, q):
    market, year = q.get("market", ""), q.get("year", "")
    where, args = ["1=1"], []
    if market:
        where.append("market_name = ?"); args.append(market)
    if year:
        where.append("strftime('%Y', order_date) = ?"); args.append(year)
    w = " AND ".join(where)
    k = con.execute(f"""SELECT COUNT(DISTINCT order_id), SUM(sales), SUM(profit),
                               COUNT(DISTINCT customer_code), AVG(discount)
                        FROM v_order_lines WHERE {w}""", args).fetchone()
    by_market = con.execute(f"SELECT market_name, SUM(sales) FROM v_order_lines WHERE {w} "
                            "GROUP BY 1 ORDER BY 2 DESC", args).fetchall()
    by_cat = con.execute(f"SELECT sub_category_name, SUM(profit) FROM v_order_lines WHERE {w} "
                         "GROUP BY 1 ORDER BY 2 DESC", args).fetchall()
    top = con.execute(f"""SELECT product_name, category_name, SUM(quantity), ROUND(SUM(sales), 2),
                                 ROUND(SUM(profit), 2)
                          FROM v_order_lines WHERE {w} GROUP BY product_code, product_name
                          ORDER BY SUM(sales) DESC LIMIT 10""", args).fetchall()
    markets = [r[0] for r in con.execute("SELECT market_name FROM market ORDER BY 1")]
    years = [r[0] for r in con.execute("SELECT DISTINCT strftime('%Y', order_date) FROM orders ORDER BY 1")]

    def sel(name, opts, cur, all_label):
        o = f'<option value="">{all_label}</option>' + "".join(
            f'<option {"selected" if x == cur else ""}>{esc(x)}</option>' for x in opts)
        return f'<label>{name.title()}<select name="{name}" onchange="this.form.submit()">{o}</select></label>'

    margin = 100 * k[2] / k[1] if k[1] else 0
    kpis = "".join(f'<div class=kpi><span>{a}</span><b>{b}</b></div>' for a, b in [
        ("Orders", f"{k[0]:,}"), ("Sales", money(k[1])), ("Profit", money(k[2])),
        ("Margin", f"{margin:.1f}%"), ("Customers", f"{k[3]:,}")])
    body = f"""<h1>Dashboard</h1>
<form class="inline card" method=get>{sel("market", markets, market, "All markets")}
{sel("year", years, year, "All years")}<a href="/">Reset</a></form>
<div class=kpis>{kpis}</div>
<div class=grid><div class=card><h2>Sales by market</h2>{bar_chart(by_market)}</div>
<div class=card><h2>Profit by sub-category</h2>{bar_chart(by_cat)}</div></div>
<div class=card><h2>Top 10 products by sales</h2>
{table(["Product", "Category", "Qty", "Sales", "Profit"], top)}</div>"""
    return page("Dashboard", body, "/")


def orders_page(con, q):
    text, country, year = q.get("q", "").strip(), q.get("country", "").strip(), q.get("year", "")
    pg = max(int(q.get("page", "1") or 1), 1)
    where, args = ["1=1"], []
    if text:
        where.append("(c.customer_name LIKE ? OR o.order_code LIKE ?)"); args += [f"%{text}%"] * 2
    if country:
        where.append("co.country_name LIKE ?"); args.append(f"%{country}%")
    if year:
        where.append("strftime('%Y', o.order_date) = ?"); args.append(year)
    base = f"""FROM orders o JOIN customer c ON c.customer_id = o.customer_id
               JOIN city ci ON ci.city_id = o.city_id JOIN state st ON st.state_id = ci.state_id
               JOIN country co ON co.country_id = st.country_id
               JOIN ship_mode sm ON sm.ship_mode_id = o.ship_mode_id
               JOIN order_priority op ON op.priority_id = o.priority_id
               WHERE {" AND ".join(where)}"""
    total = con.execute("SELECT COUNT(*) " + base, args).fetchone()[0]
    rows = con.execute(f"""SELECT o.order_id, o.order_code, o.order_date, c.customer_name, co.country_name,
                                  sm.ship_mode_name, op.priority_name,
                                  (SELECT ROUND(SUM(sales), 2) FROM order_item WHERE order_id = o.order_id)
                           {base} ORDER BY o.order_date DESC, o.order_id DESC LIMIT 25 OFFSET ?""",
                       args + [(pg - 1) * 25]).fetchall()
    trs = "".join(
        f'<tr><td><a href="/order?id={r[0]}">{esc(r[1])}</a></td><td>{esc(r[2])}</td><td>{esc(r[3])}</td>'
        f'<td>{esc(r[4])}</td><td>{esc(r[5])}</td><td>{esc(r[6])}</td><td class=n>{fmt(r[7])}</td></tr>'
        for r in rows)
    keep = {"q": text, "country": country, "year": year}
    nav = ""
    if pg > 1:
        nav += f'<a href="/orders?{urlencode({**keep, "page": pg - 1})}">&larr; Previous</a>'
    if pg * 25 < total:
        nav += f'<a href="/orders?{urlencode({**keep, "page": pg + 1})}">Next &rarr;</a>'
    years = [r[0] for r in con.execute("SELECT DISTINCT strftime('%Y', order_date) FROM orders ORDER BY 1")]
    yopts = '<option value="">All</option>' + "".join(
        f'<option {"selected" if y == year else ""}>{y}</option>' for y in years)
    body = f"""<h1>Orders</h1>
<form class="inline card" method=get>
<label>Customer or order code<input name=q value="{esc(text)}" placeholder="e.g. Alex Avila"></label>
<label>Country<input name=country value="{esc(country)}" placeholder="e.g. France"></label>
<label>Year<select name=year>{yopts}</select></label><button>Search</button></form>
<div class=card><p class=muted>{total:,} orders found, page {pg}</p>
<table><tr><th>Order</th><th>Date</th><th>Customer</th><th>Country</th><th>Ship mode</th><th>Priority</th>
<th class=n>Sales</th></tr>{trs or '<tr><td colspan=7 class=muted>No orders</td></tr>'}</table>
<div class=pager>{nav}</div></div>"""
    return page("Orders", body, "/orders")


def order_page(con, q):
    oid = q.get("id", "")
    head = con.execute("""SELECT order_code, order_date, ship_date, ship_mode_name, priority_name,
                                 customer_name, segment_name, city_name, country_name, market_name
                          FROM v_order_lines WHERE order_id = ? LIMIT 1""", (oid,)).fetchone()
    if not head:
        return page("Order", "<h1>Order not found</h1><a href='/orders'>Back to orders</a>", "/orders")
    lines = con.execute("""SELECT row_id, product_name, sub_category_name, quantity, discount,
                                  sales, profit, shipping_cost
                           FROM v_order_lines WHERE order_id = ? ORDER BY row_id""", (oid,)).fetchall()
    info = "".join(f"<tr><th>{a}</th><td>{esc(b)}</td></tr>" for a, b in zip(
        ["Order code", "Order date", "Ship date", "Ship mode", "Priority", "Customer", "Segment",
         "City", "Country", "Market"], head))
    body = f"""<h1>Order {esc(head[0])}</h1><div class=grid>
<div class=card><table>{info}</table></div>
<div class=card><h2>Order lines</h2>
{table(["Row", "Product", "Sub-category", "Qty", "Discount", "Sales", "Profit", "Shipping"], lines)}</div></div>
<a href="/orders">&larr; Back to orders</a>"""
    return page("Order", body, "/orders")


def load_research_questions():
    """Takes the RQ1-RQ5 statements straight from sql/04_queries.sql (section F)."""
    text = (ROOT / "sql" / "04_queries.sql").read_text(encoding="utf-8")
    section = text.split("-- ============ F. Research questions", 1)[1]
    blocks, cur = [], None
    for line in section.splitlines()[1:]:
        if line.startswith("-- RQ"):
            cur = {"title": line[3:].strip(), "sql": []}
            blocks.append(cur)
        elif cur is not None:
            if line.startswith("--      ") and not cur["sql"]:
                cur["title"] += " " + line[2:].strip()
            else:
                cur["sql"].append(line)
    for b in blocks:
        stmts = [s.strip() for s in "\n".join(b["sql"]).split(";") if s.strip()]
        b["sql"] = stmts
    return blocks


def queries_page(con, q):
    out = ["<h1>Research questions</h1><p class=muted>Queries are read from <code>sql/04_queries.sql</code> "
           "and run live on the database.</p>"]
    for b in load_research_questions():
        out.append(f"<div class=card><h2>{esc(b['title'])}</h2>")
        for stmt in b["sql"]:
            comment = "\n".join(l[2:].strip() for l in stmt.splitlines() if l.startswith("--"))
            sql = "\n".join(l for l in stmt.splitlines() if not l.startswith("--"))
            cur = con.execute(sql)
            cols = [d[0] for d in cur.description]
            if comment:
                out.append(f"<p class=muted>{esc(comment)}</p>")
            out.append(f"<details><summary>Show SQL</summary><pre>{esc(sql)}</pre></details>")
            out.append(table(cols, cur.fetchall()))
        out.append("</div>")
    return page("Research questions", "".join(out), "/queries")


def transaction_form(con, log_html=""):
    customers = con.execute("SELECT customer_code, customer_name FROM customer ORDER BY customer_name").fetchall()
    products = con.execute("""SELECT p.product_id, p.product_name FROM product p
                              JOIN order_item oi ON oi.product_id = p.product_id
                              GROUP BY p.product_id ORDER BY SUM(oi.sales) DESC LIMIT 300""").fetchall()
    modes = con.execute("SELECT ship_mode_id, ship_mode_name FROM ship_mode ORDER BY 1").fetchall()
    prios = con.execute("SELECT priority_id, priority_name FROM order_priority ORDER BY priority_rank").fetchall()
    demo = con.execute(f"""SELECT o.order_id, o.order_code, o.order_date, c.customer_name,
                                  (SELECT COUNT(*) FROM order_item WHERE order_id = o.order_id)
                           FROM orders o JOIN customer c ON c.customer_id = o.customer_id
                           WHERE o.order_code LIKE '{DEMO_PREFIX}%' ORDER BY o.order_id""").fetchall()
    opt = lambda rows: "".join(f'<option value="{esc(a)}">{esc(b)}</option>' for a, b in rows)
    cust = "".join(f'<option value="{esc(a)}">{esc(b)}</option>' for a, b in customers)
    demo_rows = "".join(
        f'<tr><td><a href="/order?id={r[0]}">{esc(r[1])}</a></td><td>{esc(r[2])}</td><td>{esc(r[3])}</td>'
        f'<td class=n>{r[4]}</td><td><form method=post action="/transaction/delete">'
        f'<input type=hidden name=order_id value="{r[0]}"><button class=danger>Delete</button></form></td></tr>'
        for r in demo)
    body = f"""<h1>Transaction demo</h1>
<p class=muted>A new order is two INSERTs: the header into <code>orders</code> and a line into
<code>order_item</code>. Both run inside one transaction, so either both are saved (COMMIT) or none (ROLLBACK).</p>
{log_html}
<div class=card><h2>New order</h2>
<form method=post action="/transaction" class=inline>
<label>Customer code<input name=customer list=customers value="AA-10315" required></label>
<datalist id=customers>{cust}</datalist>
<label>Product<select name=product_id>{opt(products)}</select></label>
<label>Ship mode<select name=ship_mode_id>{opt(modes)}</select></label>
<label>Priority<select name=priority_id>{opt(prios)}</select></label>
<label>Quantity<input name=quantity type=number value=2></label>
<label>Sales<input name=sales type=number step=0.01 value=250></label>
<label>Discount (0-1)<input name=discount type=number step=0.01 value=0.1></label>
<label>Profit<input name=profit type=number step=0.01 value=40></label>
<label>Shipping cost<input name=shipping_cost type=number step=0.01 value=15></label>
<label style="flex-direction:row;align-items:center;gap:6px"><input type=checkbox name=fail value=1>
Simulate a crash after the first INSERT</label>
<button>Run transaction</button></form>
<p class=muted>To see a ROLLBACK caused by the database itself, enter Discount = 1.5 or Quantity = 0:
the CHECK constraint on <code>order_item</code> fails and the already inserted order header is undone.</p></div>
<div class=card><h2>Orders created here ({len(demo)})</h2>
<table><tr><th>Order</th><th>Date</th><th>Customer</th><th class=n>Lines</th><th></th></tr>
{demo_rows or '<tr><td colspan=5 class=muted>None yet</td></tr>'}</table>
<p class=muted>Delete removes the header; <code>ON DELETE CASCADE</code> removes its lines.</p></div>"""
    return page("Transaction demo", body, "/transaction")


def run_transaction(con, f):
    """Inserts one order (header + line) in a single transaction and returns a step log."""
    log = []
    count = lambda: con.execute("SELECT (SELECT COUNT(*) FROM orders), (SELECT COUNT(*) FROM order_item)").fetchone()
    before = count()
    log.append(("", f"Before: orders = {before[0]:,}, order_item = {before[1]:,}"))
    try:
        cust = con.execute("SELECT customer_id FROM customer WHERE customer_code = ?",
                           (f.get("customer", "").strip(),)).fetchone()
        if not cust:
            raise ValueError(f"customer code {f.get('customer')!r} does not exist")
        # city/region: the customer's most recent order location
        loc = con.execute("""SELECT city_id, region_id, postal_code FROM orders WHERE customer_id = ?
                             ORDER BY order_date DESC LIMIT 1""", cust).fetchone()
        code = f"{DEMO_PREFIX}{int(time.time() * 1000) % 10**9}"
        today = time.strftime("%Y-%m-%d")
        con.execute("BEGIN")
        log.append(("tx", "BEGIN TRANSACTION"))
        cur = con.execute("""INSERT INTO orders (order_code, customer_id, order_date, ship_date, ship_mode_id,
                                                 priority_id, city_id, region_id, postal_code)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                          (code, cust[0], today, today, f.get("ship_mode_id"), f.get("priority_id"), *loc))
        oid = cur.lastrowid
        log.append(("ok", f"INSERT INTO orders ... -> order_id = {oid}, order_code = {code}"))
        if f.get("fail"):
            raise RuntimeError("simulated crash between the two INSERTs")
        con.execute("""INSERT INTO order_item (order_id, product_id, sales, quantity, discount, profit,
                                               shipping_cost) VALUES (?, ?, ?, ?, ?, ?, ?)""",
                    (oid, f.get("product_id"), f.get("sales"), f.get("quantity"), f.get("discount"),
                     f.get("profit"), f.get("shipping_cost")))
        log.append(("ok", "INSERT INTO order_item ... -> ok"))
        con.execute("COMMIT")
        log.append(("tx", "COMMIT: both rows are saved"))
        ok = True
    except Exception as e:  # noqa: BLE001 - every error must end in ROLLBACK
        log.append(("err", f"ERROR: {e}"))
        if con.in_transaction:
            con.execute("ROLLBACK")
            log.append(("tx", "ROLLBACK: nothing from this transaction is saved"))
        ok = False
    after = count()
    log.append(("", f"After:  orders = {after[0]:,}, order_item = {after[1]:,}"))
    title = "Transaction committed" if ok else "Transaction rolled back"
    lines = "".join(f'<div class="{c}">{esc(t)}</div>' for c, t in log)
    return f'<div class=card><h2>{title}</h2><div class=log>{lines}</div></div>'


def delete_order(con, f):
    oid = f.get("order_id")
    con.execute("BEGIN")
    n = con.execute(f"DELETE FROM orders WHERE order_id = ? AND order_code LIKE '{DEMO_PREFIX}%'",
                    (oid,)).rowcount
    con.execute("COMMIT")
    left = con.execute("SELECT COUNT(*) FROM order_item WHERE order_id = ?", (oid,)).fetchone()[0]
    msg = (f"DELETE FROM orders WHERE order_id = {esc(oid)} -> {n} row(s). "
           f"Lines left for this order in order_item: {left} (removed by ON DELETE CASCADE).")
    return f'<div class=card><h2>Order deleted</h2><div class=log><div class=ok>{msg}</div></div></div>'


# ---------------------------------------------------------------- server
class Handler(BaseHTTPRequestHandler):
    def send_html(self, text, status=200):
        data = text.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def handle_any(self, form=None):
        url = urlparse(self.path)
        q = {k: v[0] for k, v in parse_qs(url.query).items()}
        con = connect()
        try:
            if form is None:
                routes = {"/": dashboard, "/orders": orders_page, "/order": order_page,
                          "/queries": queries_page, "/transaction": lambda c, _: transaction_form(c)}
                handler = routes.get(url.path)
                if not handler:
                    return self.send_html(page("Not found", "<h1>Page not found</h1>"), 404)
                return self.send_html(handler(con, q))
            if url.path == "/transaction":
                return self.send_html(transaction_form(con, run_transaction(con, form)))
            if url.path == "/transaction/delete":
                return self.send_html(transaction_form(con, delete_order(con, form)))
            return self.send_html(page("Not found", "<h1>Page not found</h1>"), 404)
        except Exception as e:  # noqa: BLE001
            return self.send_html(page("Error", f"<h1>Error</h1><pre>{esc(e)}</pre>"), 500)
        finally:
            con.close()

    def do_GET(self):
        self.handle_any()

    def do_POST(self):
        size = int(self.headers.get("Content-Length", 0))
        form = {k: v[0] for k, v in parse_qs(self.rfile.read(size).decode("utf-8")).items()}
        self.handle_any(form)

    def log_message(self, fmt_, *args):
        sys.stderr.write(f"{self.command} {self.path} -> {args[1] if len(args) > 1 else ''}\n")


if __name__ == "__main__":
    if not DB_PATH.exists():
        sys.exit("superstore.db not found: run  python3 build.py  first")
    print(f"Superstore app: http://{HOST}:{PORT}  (Ctrl+C to stop)")
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
