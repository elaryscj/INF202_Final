# Keys, functional dependencies and normalization

INF 202 Final Project, Global Superstore. Every dependency below was checked
against the data with SQL (`GROUP BY X HAVING COUNT(DISTINCT Y) > 1` must return
no rows for X → Y to hold). Section owner: Alsu Sharafiyeva.

## 1. Initial structure and redundancy

The source is one CSV file, `Global_Superstore2.csv`: 51,290 rows × 24 columns,
one row per order line. It is stored unchanged in `raw_data`:

```
raw_data(Row ID, Order ID, Order Date, Ship Date, Ship Mode, Customer ID,
         Customer Name, Segment, City, State, Country, Postal Code, Market,
         Region, Product ID, Category, Sub-Category, Product Name, Sales,
         Quantity, Discount, Profit, Shipping Cost, Order Priority)
```

Redundancy in the flat table:

| Fact | Times it is repeated |
|---|---|
| Customer name and segment | once per order line: 1,590 customers in 51,290 rows (avg 32, max 97 copies) |
| Category of a sub-category | 17 sub-categories repeated in 51,290 rows |
| Order header (dates, ship mode, priority, address) | once per line: 25,754 orders in 51,290 rows |
| Country → state → city chain | repeated in every line of every order from that city |

### Anomalies in raw_data

- **Update anomaly.** If a customer changes segment, up to 97 rows must be
  updated. If one row is missed, the same customer has two segments.
- **Insertion anomaly.** A new product, customer or ship mode cannot be
  stored until somebody orders it, because every row is an order line
  (`Row ID` is the key and would have to be invented).
- **Deletion anomaly.** 1,565 products appear in only one row. Deleting that
  order line also deletes the only record that the product exists and which
  sub-category it belongs to. Ten customers have one order only, and they would
  disappear the same way.

## 2. Functional dependencies

### Dependencies that hold (checked on all 51,290 rows)

| # | Functional dependency | Type |
|---|---|---|
| FD1 | Row ID → every other attribute | key dependency |
| FD2 | Customer ID → Customer Name, Segment | non-trivial |
| FD3 | {Product ID, Product Name} → Sub-Category | non-trivial |
| FD4 | Sub-Category → Category | non-trivial |
| FD5 | {Order ID, Customer ID, Order Date} → Ship Date, Ship Mode, Order Priority, City, State, Country, Postal Code, Region, Market | non-trivial |
| FD6 | Row ID → Sales, Quantity, Discount, Profit, Shipping Cost | non-trivial (measures of one line) |
| FD7 | {City, State, Country} → State, Country | trivial (right side is a subset of the left side) |
| FD8 | {Region, Market} → Market | trivial |

Trivial FDs (X → Y with Y ⊆ X) always hold and say nothing about the data.
They are listed only to show the difference. FD2–FD6 are non-trivial.

### Dependencies that do NOT hold (important design facts)

| Expected FD | Counter-examples in the data | Consequence for the design |
|---|---|---|
| Product ID → Product Name | 457 product codes name 2+ different products | product key = (product_code, product_name) |
| Customer Name → Customer ID | 795 names belong to 2+ customers (e.g. "Aaron Hawkins" = AH-10030 and AH-30) | name is not a key, customer_code is |
| Order ID → Customer ID | 659 order codes are reused by different customers | order key = (order_code, customer, order_date) |
| City → State | 146 city names exist in several states | city key = (city_name, state_id) |
| State → Country | 16 state names exist in several countries | state key = (state_name, country_id) |
| Region → Market | "Central", "South", ... exist in 3 markets | region key = (region_name, market_id) |
| Country → Market, {City, State, Country} → Region | Austria/Vienna is booked under both EU/Central and EMEA/EMEA | region is stored per order, not per city |
| {Order, Product} → line | 33 orders contain the same product twice | order_item keeps Row ID as its key |

### Full, partial and transitive dependencies

- **Full dependency**: Y depends on the whole key and on no proper subset.
  `{order_code, customer_id, order_date} → ship_date` is full: two different
  customers can use the same order_code on the same day, so no part of the key
  is enough.
- **Partial dependency**: Y depends on a part of a composite key. When an order
  line is identified by the composite (order key, product key), then
  `ship_date, ship_mode, priority` depend only on the order part, and
  `sub_category, category` depend only on the product part. These are partial
  dependencies, and the 2NF step removes them.
- **Transitive dependency**: X → Y and Y → Z where Y is not a key.
  `Row ID → Customer ID → Segment`, `Row ID → Sub-Category → Category`,
  `order → City → State → Country`. The 3NF step removes them.

## 3. Attribute closures

The closure X⁺ is computed by repeatedly applying FD1–FD6.

1. **{Row ID}⁺** = all 24 attributes (FD1). So Row ID is a candidate key of
   raw_data. It is minimal because it has one attribute.
2. **{Customer ID}⁺** = {Customer ID, Customer Name, Segment} (FD2). It does not
   contain all attributes, so Customer ID is a key of the customer relation
   but not of raw_data.
3. **{Order ID, Customer ID, Order Date}⁺**
   = {Order ID, Customer ID, Order Date} → (FD5) + Ship Date, Ship Mode,
   Order Priority, City, State, Country, Postal Code, Region, Market
   → (FD2) + Customer Name, Segment.
   It contains every order-header attribute, so it is a candidate key of
   `orders`. Removing any attribute breaks it: {Order ID, Customer ID}⁺ does
   not include Order Date, and {Order ID, Order Date}⁺ does not include Customer
   ID (the 659 shared order codes). So the key is minimal.
4. **{Product ID, Product Name}⁺** = {Product ID, Product Name, Sub-Category}
   → (FD4) + Category. This is a candidate key of `product`. {Product ID}⁺ =
   {Product ID} only, because Product ID → Product Name does not hold.
5. **{Sub-Category}⁺** = {Sub-Category, Category}.

## 4. Normalization

### 1NF

raw_data is already in 1NF: every value is atomic (one city, one product per
row), there are no repeating groups, and Row ID identifies each row. One
change was made to the domains. The dates are text in the form 'DD-MM-YYYY', and
they are stored as ISO 'YYYY-MM-DD' so that comparison and `strftime()` work.

### 1NF → 2NF (remove partial dependencies)

The order line is the relationship between an order and a product. With the
composite key (order key, product key), the order attributes and the product
attributes depend on only part of the key. Decomposition:

```
ORDER_HEADER(order_code, customer_code, order_date, ship_date, ship_mode,
             priority, city, state, country, postal_code, region, market)
PRODUCT(product_code, product_name, sub_category, category)
ORDER_LINE(row_id, order key, product key, sales, quantity, discount,
           profit, shipping_cost)
```

ORDER_LINE keeps `row_id` as its primary key, because {order, product} is not
unique (33 orders list the same product twice).

### 2NF → 3NF (remove transitive dependencies)

| Transitive chain | New table |
|---|---|
| order → customer_code → customer_name, segment | customer, segment |
| product → sub_category → category | sub_category, category |
| order → city → state → country | city, state, country |
| order → region → market | region, market |
| order → ship_mode name / priority name | ship_mode, order_priority |

Repeated text values (segment, category, ship mode, priority, market) become
small look-up tables. Each name is then stored once, and a typo can no
longer create a new category.

### BCNF

A table is in BCNF if the left side of every non-trivial FD is a superkey.
Final check of all 14 tables:

| Table | Non-trivial FDs | Left sides | BCNF |
|---|---|---|---|
| market | market_id → market_name; market_name → market_id | both candidate keys | yes |
| region | region_id → region_name, market_id; (region_name, market_id) → region_id | both candidate keys | yes |
| country | country_id ↔ country_name | candidate keys | yes |
| state | state_id → state_name, country_id; (state_name, country_id) → state_id | candidate keys | yes |
| city | city_id → city_name, state_id; (city_name, state_id) → city_id | candidate keys | yes |
| segment | segment_id ↔ segment_name | candidate keys | yes |
| customer | customer_id → all; customer_code → all | candidate keys | yes |
| category | category_id ↔ category_name | candidate keys | yes |
| sub_category | sub_category_id → all; sub_category_name → all | candidate keys | yes |
| product | product_id → all; (product_code, product_name) → all | candidate keys | yes |
| ship_mode | ship_mode_id ↔ ship_mode_name | candidate keys | yes |
| order_priority | priority_id, priority_name, priority_rank each → all | candidate keys | yes |
| orders | order_id → all; (order_code, customer_id, order_date) → all | candidate keys | yes |
| order_item | row_id → all | primary key | yes |

There are no other FDs in the tables. In `orders`, `city_id` does not
determine `region_id` (the Vienna case), and `postal_code` is not determined
by `city_id` (11 cities have several postal codes). So all 14 tables are in
BCNF.

### Lossless decomposition and integrity

- **Lossless join.** Query E6 in `sql/04_queries.sql` joins all tables back
  together (view `v_order_lines`) and compares the result with raw_data using
  EXCEPT. It returns 0 lost rows. Every one of the 51,290 rows is rebuilt exactly.
- **Integrity.** Foreign keys, UNIQUE on every natural/alternate key, and
  CHECK constraints (discount 0–1, quantity > 0, ship_date ≥ order_date) are
  shown in `sql/03_constraints_demo.sql`. `PRAGMA foreign_key_check` returns 0
  violations.
- **Anomalies removed.** A customer's segment is now stored in one row. A new
  product can be inserted without an order. Deleting an order (ON DELETE
  CASCADE removes its lines) keeps the product and the customer.

## 5. Key types for every table

| Table | Superkeys (examples) | Candidate keys | Primary key | Alternate keys | Foreign keys | Natural key | Surrogate key | Composite key |
|---|---|---|---|---|---|---|---|---|
| market | {market_id}, {market_name}, {market_id, market_name} | market_id, market_name | market_id | market_name | — | market_name | market_id | — |
| region | {region_id}, {region_name, market_id}, {region_id, region_name} | region_id, (region_name, market_id) | region_id | (region_name, market_id) | market_id → market | (region_name, market) | region_id | (region_name, market_id) |
| country | {country_id}, {country_name} | country_id, country_name | country_id | country_name | — | country_name | country_id | — |
| state | {state_id}, {state_name, country_id} | state_id, (state_name, country_id) | state_id | (state_name, country_id) | country_id → country | (state_name, country) | state_id | (state_name, country_id) |
| city | {city_id}, {city_name, state_id} | city_id, (city_name, state_id) | city_id | (city_name, state_id) | state_id → state | (city_name, state) | city_id | (city_name, state_id) |
| segment | {segment_id}, {segment_name} | segment_id, segment_name | segment_id | segment_name | — | segment_name | segment_id | — |
| customer | {customer_id}, {customer_code}, {customer_code, customer_name} | customer_id, customer_code | customer_id | customer_code | segment_id → segment | customer_code ("Customer ID" in the CSV) | customer_id | — |
| category | {category_id}, {category_name} | category_id, category_name | category_id | category_name | — | category_name | category_id | — |
| sub_category | {sub_category_id}, {sub_category_name} | sub_category_id, sub_category_name | sub_category_id | sub_category_name | category_id → category | sub_category_name | sub_category_id | — |
| product | {product_id}, {product_code, product_name} | product_id, (product_code, product_name) | product_id | (product_code, product_name) | sub_category_id → sub_category | (product_code, product_name) | product_id | (product_code, product_name) |
| ship_mode | {ship_mode_id}, {ship_mode_name} | ship_mode_id, ship_mode_name | ship_mode_id | ship_mode_name | — | ship_mode_name | ship_mode_id | — |
| order_priority | {priority_id}, {priority_name}, {priority_rank} | priority_id, priority_name, priority_rank | priority_id | priority_name, priority_rank | — | priority_name | priority_id | — |
| orders | {order_id}, {order_code, customer_id, order_date}, {order_id, order_code} | order_id, (order_code, customer_id, order_date) | order_id | (order_code, customer_id, order_date) | customer_id, ship_mode_id, priority_id, city_id, region_id | (order_code, customer, order_date) | order_id | (order_code, customer_id, order_date) |
| order_item | {row_id}, {row_id, order_id}, {row_id, product_id} | row_id | row_id | — | order_id → orders (ON DELETE CASCADE), product_id → product | row_id ("Row ID" in the CSV) | — | — (see 2NF note) |

### Why these keys

- **Surrogate integer PKs** (`*_id`) are used for every look-up and entity
  table. The natural keys are often composite text ((order_code,
  customer_id, order_date), (product_code, product_name)). A short integer
  makes foreign keys smaller and joins faster. Natural keys are not lost:
  each one is kept as a UNIQUE alternate key.
- **order_item uses the natural key Row ID** from the CSV. It is already
  unique and stable, and keeping it lets every line be traced back to
  raw_data (used in the lossless-join check).
- **Composite keys** appear only as alternate keys, where the data forced them
  (see the FDs that do not hold).

## 6. Relationships, cardinalities and the ternary question

| Relationship | Cardinality | Implemented by |
|---|---|---|
| market – region | 1 : N | region.market_id |
| country – state – city | 1 : N : N | state.country_id, city.state_id |
| segment – customer | 1 : N | customer.segment_id |
| category – sub_category – product | 1 : N : N | FK chain |
| customer – orders | 1 : N | orders.customer_id |
| ship_mode / order_priority / city / region – orders | 1 : N | FKs in orders |
| **orders – product** | **M : N** | **associative table order_item** (an order has 1–14 products; a product is in many orders) |

**Ternary relationship.** We checked whether Customer–Order–Product is a true
ternary relationship. It is not. Every order belongs to exactly one customer
(orders.customer_id is a functional dependency of the order). So
the triple (customer, order, product) reduces to the binary relationships
customer 1:N orders and orders M:N product. Storing customer_id in order_item
would add a transitive dependency (row_id → order_id → customer_id), which
violates 3NF. The dataset has no fact that depends on three independent
entities at once, so there is no ternary relationship in the model. We
explain this here instead of inventing one.
