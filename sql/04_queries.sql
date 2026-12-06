-- =====================================================================
-- File 04: SQL analysis queries
-- Sections: A basic SQL, B aggregation, C joins, D subqueries,
--           E set operations / relational algebra, F research questions
-- =====================================================================
PRAGMA foreign_keys = ON;

-- ============ A. Basic SELECT, WHERE, ORDER BY, DISTINCT ==============

-- A1. Ten most expensive single order lines in 2014.
SELECT row_id, order_code, order_date, product_name, sales, profit
FROM v_order_lines
WHERE order_date BETWEEN '2014-01-01' AND '2014-12-31'
ORDER BY sales DESC
LIMIT 10;

-- A2. Distinct ship modes actually used for Critical orders.
SELECT DISTINCT ship_mode_name
FROM v_order_lines
WHERE priority_name = 'Critical'
ORDER BY ship_mode_name;

-- A3. Loss-making lines with a high discount on Technology products.
SELECT row_id, product_name, discount, profit
FROM v_order_lines
WHERE category_name = 'Technology' AND discount >= 0.5 AND profit < 0
ORDER BY profit ASC
LIMIT 10;

-- A4. Customers whose name starts with 'A' in the Corporate segment.
SELECT c.customer_code, c.customer_name
FROM customer c JOIN segment s ON s.segment_id = c.segment_id
WHERE c.customer_name LIKE 'A%' AND s.segment_name = 'Corporate'
ORDER BY c.customer_name;

-- ============ B. Functions and aggregation ============================

-- B1. Overall KPIs.
SELECT COUNT(*)                     AS order_lines,
       COUNT(DISTINCT order_id)     AS orders,
       ROUND(SUM(sales), 2)         AS total_sales,
       ROUND(SUM(profit), 2)        AS total_profit,
       ROUND(AVG(discount) * 100, 1) AS avg_discount_pct,
       MIN(sales)                   AS min_line_sales,
       MAX(sales)                   AS max_line_sales
FROM order_item;

-- B2. Sub-categories with total profit below zero (GROUP BY + HAVING).
SELECT sc.sub_category_name, ROUND(SUM(oi.profit), 2) AS profit
FROM order_item oi
JOIN product p       ON p.product_id = oi.product_id
JOIN sub_category sc ON sc.sub_category_id = p.sub_category_id
GROUP BY sc.sub_category_name
HAVING SUM(oi.profit) < 0;

-- B3. Average shipping days per ship mode (date functions).
SELECT sm.ship_mode_name,
       ROUND(AVG(julianday(o.ship_date) - julianday(o.order_date)), 2) AS avg_days,
       MIN(julianday(o.ship_date) - julianday(o.order_date))           AS min_days,
       MAX(julianday(o.ship_date) - julianday(o.order_date))           AS max_days
FROM orders o JOIN ship_mode sm ON sm.ship_mode_id = o.ship_mode_id
GROUP BY sm.ship_mode_name
ORDER BY avg_days;

-- ============ C. Joins =================================================

-- C1. INNER JOIN: top 10 countries by sales.
SELECT co.country_name, ROUND(SUM(oi.sales), 0) AS sales
FROM order_item oi
JOIN orders o   ON o.order_id = oi.order_id
JOIN city ci    ON ci.city_id = o.city_id
JOIN state st   ON st.state_id = ci.state_id
JOIN country co ON co.country_id = st.country_id
GROUP BY co.country_name
ORDER BY sales DESC
LIMIT 10;

-- C2. LEFT JOIN: customers with NO orders in 2014 (inactive in the last year).
SELECT c.customer_code, c.customer_name
FROM customer c
LEFT JOIN orders o ON o.customer_id = c.customer_id
                  AND o.order_date >= '2014-01-01'
WHERE o.order_id IS NULL
ORDER BY c.customer_name;

-- C3. CROSS JOIN (Cartesian product) + LEFT JOIN: every segment x category
--     combination, including combinations with zero sales.
SELECT sg.segment_name, ca.category_name,
       ROUND(COALESCE(SUM(v.sales), 0), 0) AS sales
FROM segment sg
CROSS JOIN category ca
LEFT JOIN v_order_lines v ON v.segment_name = sg.segment_name
                         AND v.category_name = ca.category_name
GROUP BY sg.segment_name, ca.category_name
ORDER BY sg.segment_name, ca.category_name;

-- C4. Self join: pairs of different products bought in the same order
--     (most frequent sub-category pairs).
SELECT s1.sub_category_name AS sub_a, s2.sub_category_name AS sub_b,
       COUNT(*) AS times_together
FROM order_item a
JOIN order_item b    ON b.order_id = a.order_id AND b.product_id > a.product_id
JOIN product pa      ON pa.product_id = a.product_id
JOIN product pb      ON pb.product_id = b.product_id
JOIN sub_category s1 ON s1.sub_category_id = pa.sub_category_id
JOIN sub_category s2 ON s2.sub_category_id = pb.sub_category_id
WHERE s1.sub_category_name < s2.sub_category_name
GROUP BY sub_a, sub_b
ORDER BY times_together DESC
LIMIT 10;

-- ============ D. Subqueries ===========================================

-- D1. Non-correlated subquery with IN: customers who bought any 'Tables'.
SELECT customer_code, customer_name
FROM customer
WHERE customer_id IN (
    SELECT o.customer_id
    FROM orders o
    JOIN order_item oi   ON oi.order_id = o.order_id
    JOIN product p       ON p.product_id = oi.product_id
    JOIN sub_category sc ON sc.sub_category_id = p.sub_category_id
    WHERE sc.sub_category_name = 'Tables')
ORDER BY customer_name
LIMIT 15;

-- D2. Correlated subquery: products whose average line sales are higher
--     than the average of their own sub-category.
SELECT p.product_name, sc.sub_category_name,
       ROUND(AVG(oi.sales), 2) AS avg_sales
FROM product p
JOIN order_item oi   ON oi.product_id = p.product_id
JOIN sub_category sc ON sc.sub_category_id = p.sub_category_id
GROUP BY p.product_id
HAVING AVG(oi.sales) > (
    SELECT AVG(oi2.sales)
    FROM order_item oi2 JOIN product p2 ON p2.product_id = oi2.product_id
    WHERE p2.sub_category_id = p.sub_category_id)
ORDER BY avg_sales DESC
LIMIT 10;

-- D3. EXISTS: customers who placed at least one Critical order shipped Same Day.
SELECT c.customer_code, c.customer_name
FROM customer c
WHERE EXISTS (
    SELECT 1 FROM orders o
    JOIN ship_mode sm      ON sm.ship_mode_id = o.ship_mode_id
    JOIN order_priority op ON op.priority_id = o.priority_id
    WHERE o.customer_id = c.customer_id
      AND sm.ship_mode_name = 'Same Day' AND op.priority_name = 'Critical')
ORDER BY c.customer_name
LIMIT 15;

-- D4. NOT EXISTS: products that were never sold with a discount.
SELECT COUNT(*) AS never_discounted_products
FROM product p
WHERE NOT EXISTS (SELECT 1 FROM order_item oi
                  WHERE oi.product_id = p.product_id AND oi.discount > 0);

-- D5. "> ALL" -- SQLite does not support ANY/ALL, so it is rewritten with MAX:
--     x > ALL (S)  is equivalent to  x > (SELECT MAX(...) FROM S).
--     Order lines more profitable than EVERY line of the Furniture category.
SELECT row_id, product_name, category_name, profit
FROM v_order_lines
WHERE profit > (SELECT MAX(profit) FROM v_order_lines WHERE category_name = 'Furniture')
ORDER BY profit DESC;

-- D6. "> ANY" rewritten with MIN: x > ANY (S)  is equivalent to  x > (SELECT MIN(...) FROM S).
--     Markets whose average discount is higher than at least one US region's average.
SELECT market_name, ROUND(AVG(discount), 3) AS avg_discount
FROM v_order_lines
GROUP BY market_name
HAVING AVG(discount) > (SELECT MIN(d) FROM (
          SELECT AVG(discount) AS d FROM v_order_lines
          WHERE market_name = 'US' GROUP BY region_name));

-- D7. Subquery in FROM (derived table): average order value per segment.
SELECT segment_name, ROUND(AVG(order_value), 2) AS avg_order_value
FROM (SELECT o.order_id, sg.segment_name, SUM(oi.sales) AS order_value
      FROM orders o
      JOIN order_item oi ON oi.order_id = o.order_id
      JOIN customer c    ON c.customer_id = o.customer_id
      JOIN segment sg    ON sg.segment_id = c.segment_id
      GROUP BY o.order_id) t
GROUP BY segment_name
ORDER BY avg_order_value DESC;

-- ============ E. Set operations and relational algebra ===============

-- E1. UNION: customers who were top-10 by sales OR top-10 by profit.
SELECT customer_name FROM (SELECT customer_name FROM v_customer_summary ORDER BY total_sales DESC LIMIT 10)
UNION
SELECT customer_name FROM (SELECT customer_name FROM v_customer_summary ORDER BY total_profit DESC LIMIT 10);

-- E2. INTERSECT: customers who bought in BOTH 2011 and 2014 (retained customers).
SELECT COUNT(*) AS retained_customers FROM (
SELECT customer_id FROM orders WHERE strftime('%Y', order_date) = '2011'
INTERSECT
SELECT customer_id FROM orders WHERE strftime('%Y', order_date) = '2014');

-- E3. EXCEPT:
--     sub-categories sold in the EU market but never in Africa (empty = full coverage).
SELECT sub_category_name FROM v_order_lines WHERE market_name = 'EU'
EXCEPT
SELECT sub_category_name FROM v_order_lines WHERE market_name = 'Africa';

-- E4. DIVISION: customers who bought from EVERY category
--     pi_{customer,category}(Purchases) ÷ pi_{category}(Category)
--     Implemented with double NOT EXISTS.
SELECT COUNT(*) AS customers_buying_all_categories
FROM customer c
WHERE NOT EXISTS (
    SELECT 1 FROM category ca
    WHERE NOT EXISTS (
        SELECT 1 FROM orders o
        JOIN order_item oi   ON oi.order_id = o.order_id
        JOIN product p       ON p.product_id = oi.product_id
        JOIN sub_category sc ON sc.sub_category_id = p.sub_category_id
        WHERE o.customer_id = c.customer_id AND sc.category_id = ca.category_id));

-- E5. DIVISION #2: customers who ordered in EVERY year 2011-2014.
SELECT c.customer_code, c.customer_name
FROM customer c
WHERE NOT EXISTS (
    SELECT y FROM (SELECT DISTINCT strftime('%Y', order_date) AS y FROM orders) yrs
    WHERE NOT EXISTS (SELECT 1 FROM orders o
                      WHERE o.customer_id = c.customer_id
                        AND strftime('%Y', o.order_date) = yrs.y))
ORDER BY c.customer_name
LIMIT 15;

-- E6. Lossless-join check: joining the normalized tables back gives exactly
--     the raw rows (the count must be 0).
SELECT COUNT(*) AS rows_lost FROM (
    SELECT CAST("Row ID" AS INTEGER), "Order ID", "Customer ID", "Product ID", "Product Name",
           "City", "Country", "Market", "Region", CAST("Sales" AS REAL)
    FROM raw_data
    EXCEPT
    SELECT row_id, order_code, customer_code, product_code, product_name,
           city_name, country_name, market_name, region_name, sales
    FROM v_order_lines);

-- ============ F. Research questions ==================================

-- RQ1. Which markets and categories bring the most profit, and which
--      sub-categories lose money in which markets?
SELECT market_name,
       ROUND(SUM(sales), 0)                      AS sales,
       ROUND(SUM(profit), 0)                     AS profit,
       ROUND(100.0 * SUM(profit) / SUM(sales), 1) AS margin_pct
FROM v_order_lines
GROUP BY market_name
ORDER BY profit DESC;

SELECT category_name,
       ROUND(SUM(sales), 0) AS sales, ROUND(SUM(profit), 0) AS profit,
       ROUND(100.0 * SUM(profit) / SUM(sales), 1) AS margin_pct
FROM v_order_lines
GROUP BY category_name
ORDER BY profit DESC;

SELECT market_name, sub_category_name, ROUND(SUM(profit), 0) AS profit
FROM v_order_lines
GROUP BY market_name, sub_category_name
HAVING SUM(profit) < 0
ORDER BY profit;

-- RQ2. How does the discount level affect profitability?
SELECT CASE WHEN discount = 0    THEN '0%'
            WHEN discount <= 0.1 THEN '1-10%'
            WHEN discount <= 0.2 THEN '11-20%'
            WHEN discount <= 0.3 THEN '21-30%'
            WHEN discount <= 0.5 THEN '31-50%'
            ELSE '>50%' END                        AS discount_band,
       COUNT(*)                                    AS lines,
       ROUND(SUM(sales), 0)                        AS sales,
       ROUND(SUM(profit), 0)                       AS profit,
       ROUND(100.0 * SUM(profit) / SUM(sales), 1)  AS margin_pct,
       ROUND(100.0 * SUM(profit < 0) / COUNT(*), 1) AS loss_lines_pct
FROM order_item
GROUP BY discount_band
ORDER BY MIN(discount);

-- RQ3. How did sales and profit change over time? (year-over-year growth,
--      window function LAG)
WITH yearly AS (
    SELECT strftime('%Y', order_date) AS yr,
           SUM(sales) AS sales, SUM(profit) AS profit,
           COUNT(DISTINCT order_id) AS orders
    FROM v_order_lines GROUP BY yr)
SELECT yr, orders, ROUND(sales, 0) AS sales, ROUND(profit, 0) AS profit,
       ROUND(100.0 * (sales - LAG(sales) OVER (ORDER BY yr)) / LAG(sales) OVER (ORDER BY yr), 1) AS sales_growth_pct
FROM yearly ORDER BY yr;

SELECT strftime('%m', order_date) AS month, ROUND(SUM(sales), 0) AS sales
FROM v_order_lines GROUP BY month ORDER BY month;

-- RQ4. Is shipping fast and cheap for urgent orders? (priority x ship mode)
SELECT op.priority_name, sm.ship_mode_name,
       COUNT(DISTINCT o.order_id) AS orders,
       ROUND(AVG(julianday(o.ship_date) - julianday(o.order_date)), 2) AS avg_ship_days,
       ROUND(100.0 * SUM(oi.shipping_cost) / SUM(oi.sales), 1)          AS ship_cost_pct_of_sales
FROM orders o
JOIN order_item oi     ON oi.order_id = o.order_id
JOIN order_priority op ON op.priority_id = o.priority_id
JOIN ship_mode sm      ON sm.ship_mode_id = o.ship_mode_id
GROUP BY op.priority_rank, sm.ship_mode_name
ORDER BY op.priority_rank DESC, avg_ship_days;

-- RQ5. Which customer segments are most valuable, and how concentrated is profit?
SELECT segment_name,
       COUNT(*)                         AS customers,
       ROUND(SUM(total_sales), 0)       AS sales,
       ROUND(SUM(total_profit), 0)      AS profit,
       ROUND(AVG(total_sales), 0)       AS avg_sales_per_customer,
       ROUND(AVG(orders_count), 1)      AS avg_orders_per_customer
FROM v_customer_summary
GROUP BY segment_name
ORDER BY profit DESC;

-- Share of total profit produced by the top 10% customers.
WITH ranked AS (
    SELECT total_profit,
           NTILE(10) OVER (ORDER BY total_profit DESC) AS decile
    FROM v_customer_summary)
SELECT decile, COUNT(*) AS customers, ROUND(SUM(total_profit), 0) AS profit,
       ROUND(100.0 * SUM(total_profit) / (SELECT SUM(total_profit) FROM v_customer_summary), 1) AS share_pct
FROM ranked GROUP BY decile ORDER BY decile;
