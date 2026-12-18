# INF 202 Final Project: Global Superstore database

Team: Segizbay Agabek, Alsu Sharafiyeva, Yelarys Serzhanuly.

## ER diagram

![ER diagram](docs/er_diagram.png)

Mermaid source: [docs/er_diagram.mmd](docs/er_diagram.mmd)

## Build the database

```
python3 build.py
```

Creates `superstore.db` (raw_data + 14 normalized tables) from `data/Global_Superstore2.csv`.

## Web app (bonus)

```
python3 app/server.py
```

Open http://127.0.0.1:8000. Python standard library only, no install needed.

- Dashboard: KPIs and charts, filter by market and year
- Orders: search by customer, order code, country, year; order details
- Research questions: RQ1-RQ5 from `sql/04_queries.sql`, run live
- Transaction demo: adds an order (header + line) in one transaction; COMMIT, ROLLBACK on a simulated crash or a CHECK error, delete with ON DELETE CASCADE

## Charts

```
python3 -m venv .venv && .venv/bin/pip install matplotlib
.venv/bin/python tools/charts.py
```

Saves `docs/charts/rq1..rq5*.png`.

## Files

- `sql/01_create_tables.sql` - tables, keys, constraints
- `sql/02_populate.sql` - moves data from raw_data into the tables
- `sql/03_constraints_demo.sql` - constraint checks
- `sql/04_queries.sql` - research questions
- `sql/05_transactions.sql` - transactions: COMMIT, ROLLBACK, SAVEPOINT
- `sql/06_views_indexes.sql` - views and indexes (EXPLAIN QUERY PLAN)
- `app/server.py` - web app
- `docs/relational_algebra.md` - relational algebra for the main queries and RQ1-RQ5
- `docs/charts/` - charts for RQ1-RQ5 (`tools/charts.py`)
- `docs/INF202_Final_Report.docx` - **final report** (`node tools/final_report.js`)
- `docs/INF202_Final_Presentation.pptx` - **defense slides**, speaker notes say who talks when (`node tools/presentation.js`)
- `docs/keys_fd_normalization.md` - key types, functional dependencies, closures, 1NF-BCNF
- `docs/results/` - output of every query (`python3 tools/run_queries.py`)
- `docs/screenshots/` - web app screenshots
- `docs/week3/` - week 3 progress reports
- `docs/Progress_Report.docx` - progress report

## Rebuild the documents

```
python3 build.py
python3 tools/run_queries.py
cd tools && npm install && cd ..
node tools/final_report.js
node tools/presentation.js
```
