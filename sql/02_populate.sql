-- =====================================================================
-- File 02: transform raw_data -> normalized tables
-- Every value comes from raw_data except order_priority.priority_rank
-- (team-defined ordering, clearly marked as supporting data).
-- Dates in the CSV are 'DD-MM-YYYY'; they are converted to ISO 'YYYY-MM-DD'
-- so that comparison, sorting and strftime() work correctly.
-- =====================================================================
PRAGMA foreign_keys = ON;
BEGIN TRANSACTION;

-- 1. Markets and regions (region is unique only inside a market)
INSERT INTO market (market_name)
SELECT DISTINCT "Market" FROM raw_data ORDER BY 1;

INSERT INTO region (region_name, market_id)
SELECT DISTINCT r."Region", m.market_id
FROM raw_data r JOIN market m ON m.market_name = r."Market"
ORDER BY 2, 1;

-- 2. Country -> state -> city hierarchy
INSERT INTO country (country_name)
SELECT DISTINCT "Country" FROM raw_data ORDER BY 1;

INSERT INTO state (state_name, country_id)
SELECT DISTINCT r."State", c.country_id
FROM raw_data r JOIN country c ON c.country_name = r."Country"
ORDER BY 2, 1;

INSERT INTO city (city_name, state_id)
SELECT DISTINCT r."City", s.state_id
FROM raw_data r
JOIN country c ON c.country_name = r."Country"
JOIN state   s ON s.state_name = r."State" AND s.country_id = c.country_id
ORDER BY 2, 1;

-- 3. Segments and customers (Customer ID -> Customer Name, Segment holds)
INSERT INTO segment (segment_name)
SELECT DISTINCT "Segment" FROM raw_data ORDER BY 1;

INSERT INTO customer (customer_code, customer_name, segment_id)
SELECT DISTINCT r."Customer ID", r."Customer Name", sg.segment_id
FROM raw_data r JOIN segment sg ON sg.segment_name = r."Segment"
ORDER BY 1;

-- 4. Category -> sub-category -> product
INSERT INTO category (category_name)
SELECT DISTINCT "Category" FROM raw_data ORDER BY 1;

INSERT INTO sub_category (sub_category_name, category_id)
SELECT DISTINCT r."Sub-Category", c.category_id
FROM raw_data r JOIN category c ON c.category_name = r."Category"
ORDER BY 1;

INSERT INTO product (product_code, product_name, sub_category_id)
SELECT DISTINCT r."Product ID", r."Product Name", sc.sub_category_id
FROM raw_data r JOIN sub_category sc ON sc.sub_category_name = r."Sub-Category"
ORDER BY 1, 2;

-- 5. Look-up tables for orders
INSERT INTO ship_mode (ship_mode_name)
SELECT DISTINCT "Ship Mode" FROM raw_data ORDER BY 1;

-- priority_rank = supporting data defined by the team (not in the CSV)
INSERT INTO order_priority (priority_name, priority_rank)
SELECT DISTINCT "Order Priority",
       CASE "Order Priority" WHEN 'Low' THEN 1 WHEN 'Medium' THEN 2
                             WHEN 'High' THEN 3 WHEN 'Critical' THEN 4 END
FROM raw_data ORDER BY 2;

-- 6. Order headers: one row per (Order ID, Customer, Order Date)
INSERT INTO orders (order_code, customer_id, order_date, ship_date,
                    ship_mode_id, priority_id, city_id, region_id, postal_code)
SELECT DISTINCT
       r."Order ID",
       cu.customer_id,
       substr(r."Order Date",7,4)||'-'||substr(r."Order Date",4,2)||'-'||substr(r."Order Date",1,2),
       substr(r."Ship Date",7,4)||'-'||substr(r."Ship Date",4,2)||'-'||substr(r."Ship Date",1,2),
       sm.ship_mode_id,
       op.priority_id,
       ci.city_id,
       rg.region_id,
       NULLIF(r."Postal Code", '')
FROM raw_data r
JOIN customer       cu ON cu.customer_code  = r."Customer ID"
JOIN ship_mode      sm ON sm.ship_mode_name = r."Ship Mode"
JOIN order_priority op ON op.priority_name  = r."Order Priority"
JOIN country        co ON co.country_name   = r."Country"
JOIN state          st ON st.state_name     = r."State" AND st.country_id = co.country_id
JOIN city           ci ON ci.city_name      = r."City"  AND ci.state_id   = st.state_id
JOIN market         mk ON mk.market_name    = r."Market"
JOIN region         rg ON rg.region_name    = r."Region" AND rg.market_id = mk.market_id
ORDER BY 3, 1;

-- 7. Order lines: one row per CSV row (Row ID is the natural key)
INSERT INTO order_item (row_id, order_id, product_id, sales, quantity,
                        discount, profit, shipping_cost)
SELECT CAST(r."Row ID" AS INTEGER),
       o.order_id,
       p.product_id,
       CAST(r."Sales" AS REAL),
       CAST(r."Quantity" AS INTEGER),
       CAST(r."Discount" AS REAL),
       CAST(r."Profit" AS REAL),
       CAST(r."Shipping Cost" AS REAL)
FROM raw_data r
JOIN customer cu ON cu.customer_code = r."Customer ID"
JOIN orders   o  ON o.order_code = r."Order ID"
                AND o.customer_id = cu.customer_id
                AND o.order_date = substr(r."Order Date",7,4)||'-'||substr(r."Order Date",4,2)||'-'||substr(r."Order Date",1,2)
JOIN product  p  ON p.product_code = r."Product ID" AND p.product_name = r."Product Name";

COMMIT;

-- 8. Indexes for frequent joins / filters
CREATE INDEX IF NOT EXISTS idx_item_order    ON order_item(order_id);
CREATE INDEX IF NOT EXISTS idx_item_product  ON order_item(product_id);
CREATE INDEX IF NOT EXISTS idx_orders_cust   ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_date   ON orders(order_date);
CREATE INDEX IF NOT EXISTS idx_orders_region ON orders(region_id);
CREATE INDEX IF NOT EXISTS idx_product_sub   ON product(sub_category_id);

-- 9. Views used by the analysis and by the web app
CREATE VIEW v_order_lines AS
SELECT oi.row_id, o.order_id, o.order_code, o.order_date, o.ship_date,
       CAST(julianday(o.ship_date) - julianday(o.order_date) AS INTEGER) AS ship_days,
       sm.ship_mode_name, op.priority_name, op.priority_rank,
       cu.customer_code, cu.customer_name, sg.segment_name,
       ci.city_name, st.state_name, co.country_name,
       rg.region_name, mk.market_name,
       p.product_code, p.product_name, sc.sub_category_name, ca.category_name,
       oi.sales, oi.quantity, oi.discount, oi.profit, oi.shipping_cost
FROM order_item oi
JOIN orders o          ON o.order_id = oi.order_id
JOIN ship_mode sm      ON sm.ship_mode_id = o.ship_mode_id
JOIN order_priority op ON op.priority_id = o.priority_id
JOIN customer cu       ON cu.customer_id = o.customer_id
JOIN segment sg        ON sg.segment_id = cu.segment_id
JOIN city ci           ON ci.city_id = o.city_id
JOIN state st          ON st.state_id = ci.state_id
JOIN country co        ON co.country_id = st.country_id
JOIN region rg         ON rg.region_id = o.region_id
JOIN market mk         ON mk.market_id = rg.market_id
JOIN product p         ON p.product_id = oi.product_id
JOIN sub_category sc   ON sc.sub_category_id = p.sub_category_id
JOIN category ca       ON ca.category_id = sc.category_id;

CREATE VIEW v_customer_summary AS
SELECT cu.customer_id, cu.customer_code, cu.customer_name, sg.segment_name,
       COUNT(DISTINCT o.order_id)  AS orders_count,
       ROUND(SUM(oi.sales), 2)     AS total_sales,
       ROUND(SUM(oi.profit), 2)    AS total_profit
FROM customer cu
JOIN segment sg      ON sg.segment_id = cu.segment_id
LEFT JOIN orders o   ON o.customer_id = cu.customer_id
LEFT JOIN order_item oi ON oi.order_id = o.order_id
GROUP BY cu.customer_id;
