# Relational algebra for the main queries

INF 202 Final Project, Global Superstore. Matches `sql/04_queries.sql`.

## Notation

| Symbol | Meaning |
|---|---|
| σ<sub>cond</sub>(R) | selection (WHERE) |
| π<sub>attrs</sub>(R) | projection (SELECT DISTINCT attrs) |
| R ⋈ S | natural join on the common key (e.g. `order_id`) |
| R ⋈<sub>cond</sub> S | theta join |
| R ⟕ S | left outer join |
| R × S | Cartesian product (CROSS JOIN) |
| ∪, ∩, − | union, intersection, difference (UNION, INTERSECT, EXCEPT) |
| ÷ | division |
| ρ<sub>name</sub>(R) | rename |
| <sub>G</sub>γ<sub>F</sub>(R) | grouping G with aggregate functions F (GROUP BY) |
| τ<sub>attr</sub>(R) | sort (ORDER BY), extended algebra |

Short names for the tables:
`OI` = order_item, `O` = orders, `C` = customer, `SG` = segment, `P` = product,
`SC` = sub_category, `CA` = category, `SM` = ship_mode, `OP` = order_priority,
`CI` = city, `ST` = state, `CO` = country, `R` = region, `M` = market.

The view `v_order_lines` is a join of all tables:

```
L = OI ⋈ O ⋈ C ⋈ SG ⋈ P ⋈ SC ⋈ CA ⋈ SM ⋈ OP ⋈ CI ⋈ ST ⋈ CO ⋈ R ⋈ M
```

## A. Selection and projection

**A2.** Ship modes used for Critical orders:

```
π ship_mode_name ( σ priority_name = 'Critical' ( O ⋈ OP ⋈ SM ) )
```

**A3.** Loss-making Technology lines with a discount of 50% or more:

```
π row_id, product_name, discount, profit (
    σ category_name = 'Technology' ∧ discount ≥ 0.5 ∧ profit < 0 ( OI ⋈ P ⋈ SC ⋈ CA ) )
```

**A4.** Corporate customers whose name starts with "A":

```
π customer_code, customer_name ( σ customer_name LIKE 'A%' ∧ segment_name = 'Corporate' ( C ⋈ SG ) )
```

## B. Aggregation

**B2.** Sub-categories with negative total profit (GROUP BY + HAVING):

```
σ profit < 0 ( sub_category_name γ SUM(profit) → profit ( OI ⋈ P ⋈ SC ) )
```

**B3.** Average shipping days per ship mode:

```
ship_mode_name γ AVG(ship_date − order_date) → avg_days ( O ⋈ SM )
```

## C. Joins

**C1.** Sales per country (inner joins along the geography chain):

```
country_name γ SUM(sales) → sales ( OI ⋈ O ⋈ CI ⋈ ST ⋈ CO )
```

**C2.** Customers with no orders in 2014 (left outer join, then keep the NULLs):

```
π customer_code, customer_name (
    σ order_id IS NULL ( C ⟕ σ order_date ≥ '2014-01-01' (O) ) )
```

The same result as a difference:

```
π customer_id (C) − π customer_id ( σ order_date ≥ '2014-01-01' (O) )
```

**C3.** Every segment × category pair (Cartesian product):

```
π segment_name, category_name ( SG × CA )
```

**C4.** Self join: pairs of products in the same order:

```
ρ a(OI) ⋈ a.order_id = b.order_id ∧ a.product_id < b.product_id ρ b(OI)
```

## D. Subqueries

**D1.** Customers who bought any "Tables" (IN becomes a semi-join):

```
π customer_code, customer_name ( C ⋉ ( O ⋈ OI ⋈ P ⋈ σ sub_category_name = 'Tables' (SC) ) )
```

**D3.** EXISTS: customers with a Critical order shipped Same Day:

```
π customer_code, customer_name (
    C ⋉ ( σ priority_name = 'Critical' (OP) ⋈ O ⋈ σ ship_mode_name = 'Same Day' (SM) ) )
```

**D4.** NOT EXISTS: products that were never sold with a discount:

```
π product_id (P) − π product_id ( σ discount > 0 (OI) )
```

**D5.** `> ALL` through MAX:

```
maxF = γ MAX(profit) → mx ( σ category_name = 'Furniture' (L) )
π row_id, product_name, profit ( σ profit > mx ( L × maxF ) )
```

## E. Set operations and division

**E1.** UNION: top-10 by sales or top-10 by profit:

```
π customer_name (TopSales) ∪ π customer_name (TopProfit)
```

**E2.** INTERSECT: customers who bought in both 2011 and 2014:

```
π customer_id ( σ year(order_date) = 2011 (O) ) ∩ π customer_id ( σ year(order_date) = 2014 (O) )
```

**E3.** EXCEPT: sub-categories sold in the EU but never in Africa:

```
π sub_category_name ( σ market_name = 'EU' (L) ) − π sub_category_name ( σ market_name = 'Africa' (L) )
```

**E4.** DIVISION: customers who bought from every category:

```
Purchases = π customer_id, category_id ( O ⋈ OI ⋈ P ⋈ SC )
Result    = Purchases ÷ π category_id (CA)
```

Division written with the basic operators (this is what the double NOT EXISTS does):

```
AllPairs = π customer_id (Purchases) × π category_id (CA)
Missing  = π customer_id ( AllPairs − Purchases )
Result   = π customer_id (Purchases) − Missing
```

**E5.** DIVISION #2: customers who ordered in every year from 2011 to 2014:

```
π customer_id, year(order_date) (O) ÷ π year(order_date) (O)
```

## F. Research questions

**RQ1.** Profit and margin per market and per category, and losing sub-categories per market:

```
market_name   γ SUM(sales), SUM(profit) (L)
category_name γ SUM(sales), SUM(profit) (L)
σ profit < 0 ( market_name, sub_category_name γ SUM(profit) → profit (L) )
```

**RQ2.** Profitability by discount band (band is a computed attribute):

```
band γ COUNT(*), SUM(sales), SUM(profit) ( π *, band(discount) (OI) )
```

**RQ3.** Sales and profit per year:

```
year γ COUNT(DISTINCT order_id), SUM(sales), SUM(profit) ( π *, year(order_date) (L) )
```

The year-over-year growth (LAG) is a window function; it has no basic relational algebra equivalent and is computed on top of the result.

**RQ4.** Ship days and shipping cost per priority × ship mode:

```
priority_name, ship_mode_name γ COUNT(DISTINCT order_id), AVG(ship_date − order_date), SUM(shipping_cost)/SUM(sales)
    ( O ⋈ OI ⋈ OP ⋈ SM )
```

**RQ5.** Customer value per segment:

```
CS  = customer_id, segment_name γ SUM(sales) → total_sales, SUM(profit) → total_profit,
      COUNT(DISTINCT order_id) → orders_count (L)
segment_name γ COUNT(*), SUM(total_sales), SUM(total_profit), AVG(total_sales), AVG(orders_count) (CS)
```
