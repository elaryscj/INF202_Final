-- =====================================================================
-- File 05: transactions (BEGIN / COMMIT / ROLLBACK / SAVEPOINT)
-- Shows atomicity: a group of changes is saved completely or not at all.
-- Run the statements ONE BY ONE in DB Browser ("Execute current line",
-- Shift+F5) and look at the SELECT results. Press "Write Changes" before
-- starting so DB Browser has no pending changes of its own.
-- In the sqlite3 CLI:  sqlite3 superstore.db < sql/05_transactions.sql
-- Every demo restores the original data, so the file can be run again.
-- =====================================================================
PRAGMA foreign_keys = ON;

-- ---------------------------------------------------------------------
-- Demo 1. COMMIT: a new order and its two lines are saved together.
-- ---------------------------------------------------------------------
BEGIN TRANSACTION;

INSERT INTO orders (order_code, customer_id, order_date, ship_date,
                    ship_mode_id, priority_id, city_id, region_id)
VALUES ('DEMO-TX-1', 1, '2014-12-30', '2015-01-02', 1, 1, 1, 1);

INSERT INTO order_item (row_id, order_id, product_id, sales, quantity, discount, profit, shipping_cost)
VALUES (900101, (SELECT order_id FROM orders WHERE order_code = 'DEMO-TX-1'), 1, 120.00, 2, 0.0, 30.00, 8.50);

INSERT INTO order_item (row_id, order_id, product_id, sales, quantity, discount, profit, shipping_cost)
VALUES (900102, (SELECT order_id FROM orders WHERE order_code = 'DEMO-TX-1'), 2, 45.00, 1, 0.1, 5.00, 3.20);

COMMIT;

-- Expected: 1 order with 2 lines, total sales 165.0
SELECT o.order_code, COUNT(*) AS lines, SUM(oi.sales) AS total_sales
FROM orders o JOIN order_item oi ON oi.order_id = o.order_id
WHERE o.order_code = 'DEMO-TX-1'
GROUP BY o.order_code;

-- ---------------------------------------------------------------------
-- Demo 2. ROLLBACK by decision: a wrong price update is cancelled.
-- ---------------------------------------------------------------------
-- Before: sales of order_id 1 = 408.3
SELECT order_id, SUM(sales) AS total_sales FROM order_item WHERE order_id = 1;

BEGIN TRANSACTION;
UPDATE order_item SET sales = sales * 10 WHERE order_id = 1;
-- Inside the transaction the change is visible: 4083.0
SELECT order_id, SUM(sales) AS total_sales FROM order_item WHERE order_id = 1;
ROLLBACK;

-- After ROLLBACK the value is back to 408.3
SELECT order_id, SUM(sales) AS total_sales FROM order_item WHERE order_id = 1;

-- ---------------------------------------------------------------------
-- Demo 3. ROLLBACK after an error: the first line is valid, the second
-- breaks the CHECK constraint (discount > 1). Because the order must be
-- all-or-nothing, we roll back and the valid line disappears too.
-- ---------------------------------------------------------------------
BEGIN TRANSACTION;

INSERT INTO order_item (row_id, order_id, product_id, sales, quantity, discount, profit, shipping_cost)
VALUES (900201, 1, 1, 50.00, 1, 0.0, 10.00, 2.00);           -- succeeds

INSERT INTO order_item (row_id, order_id, product_id, sales, quantity, discount, profit, shipping_cost)
VALUES (900202, 1, 2, 50.00, 1, 1.5, 10.00, 2.00);           -- FAILS: CHECK constraint failed

ROLLBACK;

-- Expected: 0 (neither line was saved)
SELECT COUNT(*) AS saved_lines FROM order_item WHERE row_id IN (900201, 900202);

-- ---------------------------------------------------------------------
-- Demo 4. SAVEPOINT: undo only part of a transaction.
-- ---------------------------------------------------------------------
BEGIN TRANSACTION;

UPDATE order_item SET discount = 0.2 WHERE row_id = 900101;  -- keep this
SAVEPOINT before_second_change;
UPDATE order_item SET discount = 0.9 WHERE row_id = 900102;  -- mistake
ROLLBACK TO SAVEPOINT before_second_change;                  -- undo only the mistake

COMMIT;

-- Expected: 900101 -> 0.2 (kept), 900102 -> 0.1 (unchanged)
SELECT row_id, discount FROM order_item WHERE row_id IN (900101, 900102) ORDER BY row_id;

-- ---------------------------------------------------------------------
-- Clean-up (also a transaction): deleting the demo order removes its
-- lines through ON DELETE CASCADE, so the database is as before.
-- ---------------------------------------------------------------------
BEGIN TRANSACTION;
DELETE FROM orders WHERE order_code = 'DEMO-TX-1';
COMMIT;

-- Expected: 0 and 0
SELECT (SELECT COUNT(*) FROM orders WHERE order_code = 'DEMO-TX-1') AS demo_orders,
       (SELECT COUNT(*) FROM order_item WHERE row_id >= 900000)    AS demo_lines;
