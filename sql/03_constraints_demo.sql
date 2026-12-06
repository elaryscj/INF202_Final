-- =====================================================================
-- File 03: demonstrate that PRIMARY KEY, UNIQUE, FOREIGN KEY and CHECK
-- constraints work. Run statements ONE BY ONE in DB Browser
-- ("Execute current line", Shift+F5): each INSERT below must FAIL.
-- In DB Browser foreign keys are ON by default; in the sqlite3 CLI run
-- PRAGMA foreign_keys = ON; first.
-- =====================================================================
PRAGMA foreign_keys = ON;

-- 1) PRIMARY KEY: row_id 32298 already exists
--    -> UNIQUE constraint failed: order_item.row_id
INSERT INTO order_item (row_id, order_id, product_id, sales, quantity, discount, profit, shipping_cost)
VALUES (32298, 1, 1, 10, 1, 0, 1, 1);

-- 2) UNIQUE (alternate key): customer_code must be unique
--    -> UNIQUE constraint failed: customer.customer_code
INSERT INTO customer (customer_code, customer_name, segment_id)
VALUES ('RH-19495', 'Duplicate Person', 1);

-- 3) FOREIGN KEY: order 999999 does not exist
--    -> FOREIGN KEY constraint failed
INSERT INTO order_item (row_id, order_id, product_id, sales, quantity, discount, profit, shipping_cost)
VALUES (900001, 999999, 1, 10, 1, 0, 1, 1);

-- 4) FOREIGN KEY on delete: a segment that is used by customers cannot be deleted
--    -> FOREIGN KEY constraint failed
DELETE FROM segment WHERE segment_name = 'Consumer';

-- 5) CHECK: discount must be between 0 and 1
--    -> CHECK constraint failed: discount BETWEEN 0 AND 1
INSERT INTO order_item (row_id, order_id, product_id, sales, quantity, discount, profit, shipping_cost)
VALUES (900002, 1, 1, 10, 1, 1.5, 1, 1);

-- 6) CHECK: an order cannot be shipped before it was placed
--    -> CHECK constraint failed: ship_date >= order_date
INSERT INTO orders (order_code, customer_id, order_date, ship_date, ship_mode_id, priority_id, city_id, region_id)
VALUES ('TEST-1', 1, '2014-05-10', '2014-05-01', 1, 1, 1, 1);

-- 7) NOT NULL: product name is required
--    -> NOT NULL constraint failed: product.product_name
INSERT INTO product (product_code, product_name, sub_category_id)
VALUES ('TEST-0001', NULL, 1);

-- 8) Integrity check of the whole database: must return no rows
PRAGMA foreign_key_check;
