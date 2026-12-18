-- =====================================================================
-- File 06: views and indexes
-- The views and indexes are created in 02_populate.sql (sections 8-9).
-- This file shows how they are used and that the indexes speed up queries.
-- =====================================================================
PRAGMA foreign_keys = ON;

-- 1. List the views and indexes in the database.
SELECT type, name, tbl_name
FROM sqlite_master
WHERE type IN ('view', 'index') AND name NOT LIKE 'sqlite_autoindex%'
ORDER BY type, name;

-- 2. View v_order_lines: one flat row per order line (joins all 13 tables).
--    Analysts can query it without writing 12 joins every time.
SELECT order_code, order_date, customer_name, country_name, market_name,
       product_name, category_name, sales, profit
FROM v_order_lines
WHERE country_name = 'Kazakhstan'
ORDER BY order_date
LIMIT 10;

-- 3. View v_customer_summary: totals per customer (used by RQ5 and E1).
SELECT customer_code, customer_name, segment_name, orders_count,
       total_sales, total_profit
FROM v_customer_summary
ORDER BY total_profit DESC
LIMIT 10;

-- 4. Index idx_orders_date: the plan says SEARCH ... USING INDEX.
EXPLAIN QUERY PLAN
SELECT * FROM orders WHERE order_date BETWEEN '2014-01-01' AND '2014-01-31';

-- 5. The same query without the index is a full table SCAN.
--    (run 5a-5c one by one, 5c puts the index back)
DROP INDEX idx_orders_date;                                            -- 5a
EXPLAIN QUERY PLAN
SELECT * FROM orders WHERE order_date BETWEEN '2014-01-01' AND '2014-01-31'; -- 5b
CREATE INDEX idx_orders_date ON orders(order_date);                    -- 5c

-- 6. Index on a foreign key used in joins: order lines of one order.
EXPLAIN QUERY PLAN
SELECT * FROM order_item WHERE order_id = 100;
