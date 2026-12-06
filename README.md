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

## Files

- `sql/01_create_tables.sql` - tables, keys, constraints
- `sql/02_populate.sql` - moves data from raw_data into the tables
- `sql/03_constraints_demo.sql` - constraint checks
- `sql/04_queries.sql` - research questions
- `sql/05_transactions.sql` - transactions: COMMIT, ROLLBACK, SAVEPOINT
- `docs/Progress_Report.docx` - progress report
