# Olist dashboard: Power BI build guide

The saved `olist_dashboard.pbix` contains all three report pages. Use this guide to maintain
or rebuild them, and use `VALIDATION.md` to compare Desktop results with the SQL benchmarks.

## 0. Resume the existing report

- Open `powerbi/olist_dashboard.pbix` in Power BI Desktop on Windows. The report opens on
  **Executive Overview**. The hidden **Validation** page remains available in Desktop, and
  **Query 2** in DAX Query View contains the saved numerical checks.
- The saved report already contains a semantic model. Confirm the relationships, date table,
  and sort settings against the rebuild reference below. Check for the `07_cohort_retention`
  table and import it once if absent. Run the unfiltered V01 baseline before editing measures.
- Refresh the source files when the underlying data has changed. From the repository root,
  with the virtual environment active:

      python run_pipeline.py etl
      python run_pipeline.py model
      python run_pipeline.py analyze
      python run_pipeline.py export

  `export` writes seven local CSV files to `data/processed/powerbi/`, and `analyze` regenerates
  `docs/analysis/07_cohort_retention.csv`. If the checkout is in a different location, use
  **Home → Transform data ▼ → Edit parameters**. Set `RepositoryRoot` to the folder that
  contains `run_pipeline.py`, then choose **OK** and **Apply changes**. This parameter sets the
  base folder for all eight sources. Use **Home → Refresh** to reload the current sources.
- Use Section 3 when changing the measures, and Sections 4–6 when editing or rebuilding
  the report pages. Sections 1–2 cover a rebuild of the semantic model.
- Turn off automatic date tables: File > Options and settings > Options > Current File >
  Data Load > untick **Time intelligence: Auto date/time**. Otherwise Power BI creates hidden
  date tables that confuse the date logic.
- Set the file locale: File > Options > Current File > Regional Settings > **English (United
  States)**, so that "." is read as the decimal separator.

## 1. Rebuild reference · Import the data

For a new report, create a required Text parameter named `RepositoryRoot` under **Home →
Manage Parameters** in Power Query. Use the local folder containing `run_pipeline.py` as its
value. In the Power Query Source step, make each CSV path relative to that parameter. For
example, the seller query reads:

```powerquery
File.Contents(Text.TrimEnd(RepositoryRoot, {"\", "/"}) & "\data\processed\powerbi\dim_seller.csv")
```

Apply the CSV options and column types below. Use `\docs\analysis\07_cohort_retention.csv`
as the relative suffix for the cohort source.

Home > Get data > Text/CSV, then load each of these files from `data/processed/powerbi/`.
In the preview click **Transform Data** (not Load) so you can set the column types in Power
Query. Use File origin **65001: Unicode (UTF-8)**.

Set these column types (select the column, Transform > Data Type). Columns not listed stay
as Text or as detected.

| Table | Whole number | Date | Date/Time | Decimal (use **Fixed decimal number** for money) | Text |
|---|---|---|---|---|---|
| dim_date | date_key, year, quarter, month, day_of_month, day_of_week, is_weekend | full_date | | | month_name, year_month, day_name |
| dim_customer | customer_key | | | latitude, longitude (Decimal number) | customer_id, customer_unique_id, zip_code_prefix, city, state |
| dim_product | product_key, name_length, description_length, photos_qty | | | weight_g, length_cm, height_cm, width_cm (Decimal number) | product_id, category_name, category_name_english |
| dim_seller | seller_key | | | latitude, longitude (Decimal number) | seller_id, zip_code_prefix, city, state |
| fact_orders | order_key, customer_key, is_delivered, purchase_date_key, approved_date_key, carrier_date_key, delivered_date_key, estimated_delivery_date_key, review_creation_date_key, delivery_date_inconsistent, delivery_delay_days, is_late, item_count, payment_count, review_score | | purchase_timestamp, approved_timestamp, carrier_timestamp, delivered_timestamp | items_price_total, items_freight_total, payment_total (Fixed decimal number) | order_id, order_status |
| fact_order_items | order_item_key, order_key, order_item_id, product_key, seller_key, purchase_date_key, is_delivered | | shipping_limit_timestamp | price, freight_value (Fixed decimal number) | |
| fact_order_payments | order_payment_key, order_key, payment_sequential, payment_installments, payment_value_non_positive | | | payment_value (Fixed decimal number) | payment_type |

Why Fixed decimal number for money: it stores exactly 4 decimals, so sums of prices match the
SQL results to the cent. Click **Close & Apply**.

Import `docs/analysis/07_cohort_retention.csv` and name the table `07_cohort_retention`.
Set `cohort_month` to Text, the three `return_rate_*_pct` columns to Decimal number, and the
remaining columns to Whole number. Keep blank rates as null. These source rates are percentage
points. The DAX card measures convert them to ratios.

## 2. Rebuild reference · Model view

Delete any relationship Power BI created automatically that is not in this list, then create
these (drag the key from the "one" side to the "many" side; all single direction, one to many):

| From (one) | To (many) | Active |
|---|---|---|
| dim_date[date_key] | fact_orders[purchase_date_key] | **Yes** |
| dim_date[date_key] | fact_orders[delivered_date_key] | **No (inactive)** |
| dim_customer[customer_key] | fact_orders[customer_key] | Yes |
| fact_orders[order_key] | fact_order_items[order_key] | Yes |
| fact_orders[order_key] | fact_order_payments[order_key] | Yes |
| dim_product[product_key] | fact_order_items[product_key] | Yes |
| dim_seller[seller_key] | fact_order_items[seller_key] | Yes |

Notes:
- Do NOT relate dim_date to fact_order_items. Power BI allows only one active path between two
  tables, and dates already reach the items through fact_orders. (fact_order_items still has a
  purchase_date_key column; just do not use it for a relationship.)
- Do NOT relate the imported 07_cohort_retention table to anything.
- The inactive delivered-date relationship is used by one measure (Revenue by Delivery Month)
  through USERELATIONSHIP.
- dim_seller is not used by any page. It stays in the model for completeness.

What this means for measures (this is the idea to explain in an interview): a filter flows
from a dimension to the facts below it, never upward. A filter on dim_product (category)
reaches only fact_order_items, so every measure sliced by category is defined on the item
table. A filter on dim_customer (state) or on dates reaches fact_orders and, through it, the
items and payments. That is why revenue by category and late rate by state are separate
measures at different grains.

Then:
1. dim_date: Table tools > **Mark as date table** > choose full_date.
2. Hide the key columns in report view (right-click > Hide in report view): every column
   ending in `_key`, plus order_id, customer_id, product_id, seller_id.
3. For every numeric column, set Summarize by to **None** (Column tools), except where you
   plan to drag it directly. The measures do all the aggregation.

## 3. Apply the DAX handoff

1. In the existing model, compare the following measures with `measures.dax` and update them
   in their current home table. Add the helper before updating the YoY percentages.
   - `Revenue Prev Month` and `Revenue MoM %`
   - `YoY Window Is Comparable`, `Revenue YoY %`, and `Orders YoY %`
   - `Payments Share %`, `Payment Value Share %`, and `Orders Paid With 2+ Payment Types`
   - `Return Within 30 Days %`, `Return Within 90 Days %`, and `Return Within 180 Days %`
2. For a rebuild, create `_Measures` with Home > Enter data. Give it one placeholder row,
   add the measures there, then hide the placeholder column. Create the five calculated columns
   from Part 1 in their named fact tables. Sort `delay_bucket` by `delay_bucket_order` and
   `installment_group` by `installment_group_order`, then hide those two sort columns.
3. In the model formula bar, paste one `Name = expression` block at a time. To apply multiple
   measures through **DAX Query View**, convert each block to a table-qualified `DEFINE MEASURE`,
   run an `EVALUATE` query, then use **Update model**. Use the actual home-table name in the
   existing model. The following example shows query syntax for an unchanged measure.

   ```dax
   DEFINE
       MEASURE '_Measures'[Orders Placed] = COUNTROWS ( fact_orders )
   EVALUATE
       ROW ( "Orders Placed", [Orders Placed] )
   ```

4. Hide `YoY Window Is Comparable`, `Freight Burden Rank`, and `State Late Rate Rank` in Report
   view. Apply the formats listed in `measures.dax`.
   Use BRL for currency and **Display units → None** on validation cards to see full values.

Quick test with filters cleared: `[Delivered Orders]` must show **96,478**. Recheck V02, V03,
V08, V09, V10, and V11 after applying the updated measures.

## 4. Page 1: Executive overview

Purpose: the business at a glance, and the trend.

    +----------------------------------------------------------------------+
    | Olist marketplace: executive overview          [trend date slicer]  |
    +----------+----------+----------+----------+----------+---------------+
    | Delivered| Delivered| Avg order| Late     | Avg      | Repeat buyer  |
    | revenue  | orders   | value    | rate %   | review   | rate %        |
    +----------+----------+----------+----------+----------+---------------+
    |  Monthly delivered revenue (columns) + orders placed (line)          |
    |                                                                      |
    +----------------------------------------------------------------------+
    |  Jan–Aug 2018 vs Jan–Aug 2017: orders growth and revenue growth       |
    +-------------------------------------+--------------------------------+
    |  Revenue MoM % by month (table)     |  Revenue: placed vs delivered  |
    |                                     |  month (line chart)            |
    +-------------------------------------+--------------------------------+

- **Trend date slicer**: use `dim_date[full_date]` (the date field), type Between. Default to
  January 1, 2017 through August 31, 2018. Set those inclusive bounds as visual-level filters
  on the slicer and the three monthly visuals so clearing the slicer keeps the SQL trend window.
  In **Edit interactions**, let this slicer filter only the three monthly visuals. The slicer
  may select partial months. Revenue and order counts follow the selected dates, while growth
  percentages appear only for complete, comparable periods.
- **All-period cards**: [Delivered Revenue], [Delivered Orders], [Avg Order Value],
  [Late Rate %], [Avg Review Score], [Repeat Rate %]. Label the group **All-period KPIs**.
  Set interactions from the slicer and monthly chart selections to **None** on these cards.
- **Fixed YoY cards**: [Orders YoY %] and [Revenue YoY %], with an inclusive visual filter of
  January 1 through August 31, 2018. Label the comparison **Jan–Aug 2018 vs Jan–Aug 2017** and
  label the metrics **Orders placed growth** and **Delivered revenue growth**. Set interactions
  from the slicer and monthly charts to **None** on these cards.
- **Combo chart** (Line and clustered column): X axis dim_date[year_month]; columns
  [Delivered Revenue]; line [Orders Placed] on the secondary axis.
- **Table**: dim_date[year_month], [Delivered Revenue], [Revenue MoM %], [Revenue YoY %].
  Sort the table and both monthly chart axes by `year_month` ascending. Monthly YoY values
  appear for complete months from January through August 2018 with a complete 2017 comparison.
- **Line chart**: X axis dim_date[year_month]; values [Delivered Revenue] and
  [Revenue by Delivery Month]. Label the series **By purchase month** and **By delivery month**.
  The chart compares when orders were placed and when they arrived, aggregated by month.
- Add a text box under the title with the definition: "Revenue = item price of delivered
  orders, freight excluded."

## 5. Page 2: Products and categories

Purpose: which categories drive revenue, and which carry high freight cost.

    +----------------------------------------------------------------------+
    | Products and categories                                [date slicer] |
    +---------------------------------+------------------------------------+
    |  Top 10 categories by revenue   |  Pareto: revenue (columns) and     |
    |  (bar chart)                    |  cumulative share % (line)         |
    +---------------------------------+------------------------------------+
    |  Freight % of price, categories |  Category table                    |
    |  with 100+ items (bar chart)    |                                    |
    +---------------------------------+------------------------------------+

- **Bar chart**: Y axis dim_product[category_name_english]. X axis [Item Revenue]. Set
  [Revenue Rank] between 1 and 10 in the visual filters.
- **Pareto**: X axis dim_product[category_name_english], sorted by [Item Revenue] descending;
  columns [Item Revenue]; line [Cumulative Revenue Share %] on the secondary axis. Visual
  filter: [Revenue Rank] between 1 and 20. Keep one category per row. Label the line **Share of
  all category revenue** and set the secondary axis to 0%–100%. With dates cleared, the 20th
  point should be 84.06%.
- **Freight bar chart**: Y axis dim_product[category_name_english]; X axis
  [Freight % of Price Min 100 Items]. Set [Freight Burden Rank] between 1 and 10 in the visual
  filters. The title identifies the 100-item minimum. Freight share is freight divided by item price.
- **Table**: category, [Items Sold], [Item Revenue], [Revenue Share %], [Revenue Rank],
  [Freight % of Price].
- Default the page date slicer to all dates and leave it unsynced from Overview. With the
  slicer cleared, category values must match V05. When users select dates, the Pareto share
  still uses all categories within those dates. Keep cross-filtering from individual category
  visual selections off for the Pareto and freight rankings to retain their comparison sets.

## 6. Page 3: Customers and delivery

Purpose: how review scores vary with delivery timing, how often customers return, and how they pay.

    +----------------------------------------------------------------------+
    | Customers and delivery                                               |
    +----------------------+----------------------+------------------------+
    | Repeat buyers (card) | Repeat rate (card)   | Returned within 30 /   |
    |                      |                      | 90 / 180 days (cards)  |
    +----------------------+----------------------+------------------------+
    | Review score by delay bucket                | Late rate % by state    |
    | (columns) + low-review share (line)         | (300+ orders, bar)      |
    +---------------------------------------------+-------------------------+
    | Payment value share by type (bar)           | Credit card installments|
    |                                             | (columns)               |
    +---------------------------------------------+-------------------------+

- **Cards**: [Repeat Buyers], [Repeat Rate %], [Orders Paid With 2+ Payment Types]. Keep the
  2+ payment types card independent of selections in the payment and installment charts
  using **Edit interactions → None**.
- **Return-rate cards**: [Return Within 30 Days %], [Return Within 90 Days %], and
  [Return Within 180 Days %]. Use two decimal places with percentage formatting. Label the
  group **Fixed cohort benchmark · Jan 2017–Aug 2018 first purchases**. Only buyers with
  enough follow-up time are included. A return must be at least 24 hours after the first
  delivered order was placed. These cards display the pooled benchmark from query 07.
- **Delay chart**: X axis fact_orders[delay_bucket]; columns [Avg Review Score]; line
  [Low Review Share %] on the secondary axis. Visual filter: delay_bucket is not blank.
- **State bar chart**: Y axis dim_customer[state]. X axis [Late Rate % Min 300 Orders]. Set
  [State Late Rate Rank] between 1 and 10 in the visual filters.
- **Payment bar chart**: Y axis fact_order_payments[payment_type]; X axis
  [Payment Value Share %].
- **Installments chart**: X axis fact_order_payments[installment_group]; columns
  [Payments Share %]. Visual filter: payment_type = credit_card. Label the axis **Share of
  all delivered payments in scope**. Both payment visuals preserve date and customer filters
  when calculating the denominator.
- Set selections from the payment and installment charts to **None** for each other. Keep
  cohort cards fixed and leave Overview's date slicer unsynced on this page.

## 7. Validate against the SQL results

Work through `VALIDATION.md` in Desktop before styling. Validate filter scope and interactions
on the three report pages as well as numerical values on the Validation page.

## 8. Style, save and publish

- Use one theme (View > Themes), consistent number formats, and a title on every visual.
- Keep every page to its single question; avoid more than 6 to 8 visuals per page.
- Save `olist_dashboard.pbix` locally in this folder. It embeds the imported data.
  The portfolio includes PNG images of the three report pages in `docs/screenshots/`.
- For your README: a screenshot of each page, the list of the 10 SQL analyses, and one
  sentence on each insight.

## 9. Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| A measure by category shows the same value on every row | The measure reads fact_orders. Category filters reach only fact_order_items; use the item measures (section D of measures.dax) |
| "A circular dependency" or an ambiguity error on a relationship | Two active paths between two tables. Keep only the relationships in section 2 |
| Revenue differs by a few cents | The money columns were imported as Decimal number instead of Fixed decimal number |
| Dates show as text, or time intelligence measures return blank | dim_date[full_date] is not a Date type, or the table is not marked as a date table |
| Counts are wrong for orders without a review or delay | A column was imported as Text; set whole-number types in section 1 |
| A "(Blank)" row appears next to a month table | Orders without a delivery date (8 orders, 1,249.18 of revenue) show under Revenue by Delivery Month; filter the table to the months of interest |
| [Repeat Buyers] is slow | Normal: it iterates 93,000 people. It should finish in seconds; do not put it in a table with thousands of rows |
