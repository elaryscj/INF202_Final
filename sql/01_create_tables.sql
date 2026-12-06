-- =====================================================================
-- INF 202 Final Project - Global Superstore database
-- Team: Segizbay Agabek (250118006), Alsu Sharafiyeva (250118002),
--       Yelarys Serzhanuly (250118013)
-- File 01: create the normalized relational tables (3NF / BCNF)
-- raw_data (the original CSV, all 24 columns as TEXT) is created by
-- build.py or by "File > Import > Table from CSV" in DB Browser.
-- =====================================================================
PRAGMA foreign_keys = ON;

DROP VIEW  IF EXISTS v_order_lines;
DROP VIEW  IF EXISTS v_customer_summary;
DROP TABLE IF EXISTS order_item;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS product;
DROP TABLE IF EXISTS sub_category;
DROP TABLE IF EXISTS category;
DROP TABLE IF EXISTS customer;
DROP TABLE IF EXISTS segment;
DROP TABLE IF EXISTS city;
DROP TABLE IF EXISTS state;
DROP TABLE IF EXISTS country;
DROP TABLE IF EXISTS region;
DROP TABLE IF EXISTS market;
DROP TABLE IF EXISTS ship_mode;
DROP TABLE IF EXISTS order_priority;

-- ---------- Geography ------------------------------------------------
CREATE TABLE market (
    market_id    INTEGER PRIMARY KEY,               -- surrogate key
    market_name  TEXT    NOT NULL UNIQUE            -- natural / alternate key
);

-- "Central" or "South" exist in several markets, so a region is
-- identified by (region_name, market_id), not by its name alone.
CREATE TABLE region (
    region_id    INTEGER PRIMARY KEY,
    region_name  TEXT    NOT NULL,
    market_id    INTEGER NOT NULL REFERENCES market(market_id),
    UNIQUE (region_name, market_id)                 -- composite alternate key
);

CREATE TABLE country (
    country_id   INTEGER PRIMARY KEY,
    country_name TEXT    NOT NULL UNIQUE
);

CREATE TABLE state (
    state_id     INTEGER PRIMARY KEY,
    state_name   TEXT    NOT NULL,
    country_id   INTEGER NOT NULL REFERENCES country(country_id),
    UNIQUE (state_name, country_id)
);

CREATE TABLE city (
    city_id      INTEGER PRIMARY KEY,
    city_name    TEXT    NOT NULL,
    state_id     INTEGER NOT NULL REFERENCES state(state_id),
    UNIQUE (city_name, state_id)
);

-- ---------- Customers ------------------------------------------------
CREATE TABLE segment (
    segment_id   INTEGER PRIMARY KEY,
    segment_name TEXT    NOT NULL UNIQUE
);

CREATE TABLE customer (
    customer_id   INTEGER PRIMARY KEY,              -- surrogate key
    customer_code TEXT    NOT NULL UNIQUE,          -- natural key from CSV ("Customer ID")
    customer_name TEXT    NOT NULL,
    segment_id    INTEGER NOT NULL REFERENCES segment(segment_id)
);

-- ---------- Products -------------------------------------------------
CREATE TABLE category (
    category_id   INTEGER PRIMARY KEY,
    category_name TEXT    NOT NULL UNIQUE
);

CREATE TABLE sub_category (
    sub_category_id   INTEGER PRIMARY KEY,
    sub_category_name TEXT    NOT NULL UNIQUE,
    category_id       INTEGER NOT NULL REFERENCES category(category_id)
);

-- In the source, "Product ID" is NOT unique (one code can name several
-- different products), so the product is identified by (code, name).
CREATE TABLE product (
    product_id      INTEGER PRIMARY KEY,            -- surrogate key
    product_code    TEXT    NOT NULL,
    product_name    TEXT    NOT NULL,
    sub_category_id INTEGER NOT NULL REFERENCES sub_category(sub_category_id),
    UNIQUE (product_code, product_name)             -- composite candidate key
);

-- ---------- Order look-ups -------------------------------------------
CREATE TABLE ship_mode (
    ship_mode_id   INTEGER PRIMARY KEY,
    ship_mode_name TEXT    NOT NULL UNIQUE
);

-- priority_rank is SUPPORTING DATA added by the team (Low=1 ... Critical=4)
-- so that priorities can be sorted; it is not part of the original CSV.
CREATE TABLE order_priority (
    priority_id    INTEGER PRIMARY KEY,
    priority_name  TEXT    NOT NULL UNIQUE,
    priority_rank  INTEGER NOT NULL UNIQUE CHECK (priority_rank BETWEEN 1 AND 4)
);

-- ---------- Orders (header) ------------------------------------------
-- "Order ID" repeats for different customers/dates in the source,
-- so the order header is identified by (order_code, customer_id, order_date).
-- region_id is stored per order because the same city (e.g. Vienna) is
-- booked under two different markets/regions in the data (city -/-> region).
CREATE TABLE orders (
    order_id      INTEGER PRIMARY KEY,              -- surrogate key
    order_code    TEXT    NOT NULL,
    customer_id   INTEGER NOT NULL REFERENCES customer(customer_id),
    order_date    TEXT    NOT NULL,                 -- ISO 'YYYY-MM-DD'
    ship_date     TEXT    NOT NULL,
    ship_mode_id  INTEGER NOT NULL REFERENCES ship_mode(ship_mode_id),
    priority_id   INTEGER NOT NULL REFERENCES order_priority(priority_id),
    city_id       INTEGER NOT NULL REFERENCES city(city_id),
    region_id     INTEGER NOT NULL REFERENCES region(region_id),
    postal_code   TEXT,                             -- only US orders have one
    UNIQUE (order_code, customer_id, order_date),
    CHECK (ship_date >= order_date)
);

-- ---------- Order lines (associative table Orders M:N Product) --------
CREATE TABLE order_item (
    row_id        INTEGER PRIMARY KEY,              -- natural key from CSV ("Row ID")
    order_id      INTEGER NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    product_id    INTEGER NOT NULL REFERENCES product(product_id),
    sales         REAL    NOT NULL CHECK (sales >= 0),
    quantity      INTEGER NOT NULL CHECK (quantity > 0),
    discount      REAL    NOT NULL CHECK (discount BETWEEN 0 AND 1),
    profit        REAL    NOT NULL,
    shipping_cost REAL    NOT NULL CHECK (shipping_cost >= 0)
);
