"""Draws the charts for research questions RQ1-RQ5 into docs/charts/*.png.

Run:  .venv/bin/python tools/charts.py   (needs matplotlib and superstore.db)
"""
import sqlite3
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "docs" / "charts"
OUT.mkdir(parents=True, exist_ok=True)
db = sqlite3.connect(ROOT / "superstore.db")

BLUE, RED, GREY = "#2b6cb0", "#c53030", "#718096"
plt.rcParams.update({"font.size": 10, "axes.spines.top": False, "axes.spines.right": False})


def q(sql):
    return db.execute(sql).fetchall()


def money(ax, axis="y"):
    fmt = matplotlib.ticker.FuncFormatter(lambda v, _: ("-" if v < 0 else "") + (f"${abs(v)/1e6:.1f}M" if abs(v) >= 1e6 else f"${abs(v)/1e3:.0f}K"))
    (ax.yaxis if axis == "y" else ax.xaxis).set_major_formatter(fmt)


def save(fig, name):
    fig.tight_layout()
    fig.savefig(OUT / name, dpi=150)
    plt.close(fig)
    print("saved", OUT / name)


# RQ1: profit by market + the biggest losing market/sub-category pairs
rows = q("""SELECT market_name, SUM(profit) FROM v_order_lines
            GROUP BY market_name ORDER BY 2""")
loss = q("""SELECT market_name || ' / ' || sub_category_name, SUM(profit) FROM v_order_lines
            GROUP BY market_name, sub_category_name HAVING SUM(profit) < 0 ORDER BY 2 DESC""")[-8:]
fig, (a, b) = plt.subplots(1, 2, figsize=(12, 4.5))
a.barh([r[0] for r in rows], [r[1] for r in rows], color=BLUE)
a.set_title("RQ1. Total profit by market"); money(a, "x")
b.barh([r[0] for r in loss], [r[1] for r in loss], color=RED)
b.set_title("RQ1. Biggest losses: market / sub-category"); money(b, "x")
save(fig, "rq1_profit_by_market.png")

# RQ2: margin by discount band
rows = q("""SELECT CASE WHEN discount = 0 THEN '0%' WHEN discount <= 0.1 THEN '1-10%'
                        WHEN discount <= 0.2 THEN '11-20%' WHEN discount <= 0.3 THEN '21-30%'
                        WHEN discount <= 0.5 THEN '31-50%' ELSE '>50%' END AS band,
                   100.0 * SUM(profit) / SUM(sales)
            FROM order_item GROUP BY band ORDER BY MIN(discount)""")
fig, ax = plt.subplots(figsize=(8, 4.5))
vals = [r[1] for r in rows]
bars = ax.bar([r[0] for r in rows], vals, color=[BLUE if v >= 0 else RED for v in vals])
ax.bar_label(bars, fmt="%.1f%%", padding=2)
ax.axhline(0, color=GREY, lw=0.8)
ax.set_title("RQ2. Profit margin by discount level"); ax.set_ylabel("margin, % of sales")
save(fig, "rq2_discount_margin.png")

# RQ3: sales and profit per year
rows = q("""SELECT strftime('%Y', order_date), SUM(sales), SUM(profit)
            FROM v_order_lines GROUP BY 1 ORDER BY 1""")
fig, ax = plt.subplots(figsize=(8, 4.5))
yrs = [r[0] for r in rows]
ax.plot(yrs, [r[1] for r in rows], marker="o", color=BLUE, label="Sales")
ax.plot(yrs, [r[2] for r in rows], marker="o", color=RED, label="Profit")
ax.set_title("RQ3. Sales and profit by year"); money(ax); ax.legend(frameon=False)
save(fig, "rq3_sales_by_year.png")

# RQ4: average ship days per priority x ship mode
rows = q("""SELECT op.priority_name, sm.ship_mode_name,
                   AVG(julianday(o.ship_date) - julianday(o.order_date))
            FROM orders o JOIN order_priority op ON op.priority_id = o.priority_id
            JOIN ship_mode sm ON sm.ship_mode_id = o.ship_mode_id
            GROUP BY op.priority_rank, sm.ship_mode_name ORDER BY op.priority_rank DESC""")
prios = list(dict.fromkeys(r[0] for r in rows))
modes = ["Same Day", "First Class", "Second Class", "Standard Class"]
data = {(r[0], r[1]): r[2] for r in rows}
fig, ax = plt.subplots(figsize=(9, 4.5))
w = 0.2
colors = ["#1a365d", BLUE, "#63b3ed", "#bee3f8"]
for i, m in enumerate(modes):
    xs = [j + (i - 1.5) * w for j in range(len(prios))]
    ax.bar(xs, [data.get((p, m), 0) for p in prios], w, label=m, color=colors[i])
ax.set_xticks(range(len(prios)), prios)
ax.set_title("RQ4. Average shipping days by order priority and ship mode")
ax.set_ylabel("days"); ax.legend(frameon=False, ncol=4, loc="upper left")
save(fig, "rq4_shipping_days.png")

# RQ5: profit per segment + profit share of customer deciles
seg = q("SELECT segment_name, SUM(total_profit) FROM v_customer_summary GROUP BY 1 ORDER BY 2 DESC")
dec = q("""WITH r AS (SELECT total_profit, NTILE(10) OVER (ORDER BY total_profit DESC) d
                      FROM v_customer_summary)
           SELECT d, 100.0 * SUM(total_profit) / (SELECT SUM(total_profit) FROM v_customer_summary)
           FROM r GROUP BY d ORDER BY d""")
fig, (a, b) = plt.subplots(1, 2, figsize=(12, 4.5))
a.bar([r[0] for r in seg], [r[1] for r in seg], color=BLUE)
a.set_title("RQ5. Total profit by customer segment"); money(a)
vals = [r[1] for r in dec]
bars = b.bar([f"Top {r[0]*10}%" if r[0] == 1 else f"D{r[0]}" for r in dec], vals,
             color=[BLUE if v >= 0 else RED for v in vals])
b.bar_label(bars, fmt="%.0f%%", padding=2)
b.axhline(0, color=GREY, lw=0.8)
b.set_title("RQ5. Share of total profit by customer decile"); b.set_ylabel("% of total profit")
save(fig, "rq5_segments.png")
