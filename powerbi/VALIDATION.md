# Dashboard validation checklist

The expected values below come from the checked-in SQL analysis, read-only queries on the star
database, or independent checks against the raw Kaggle files. Use the existing **Validation** page
for temporary cards and tables, work through the checks in order, and record the Desktop results.
Hide that page after sign-off.

Rules: clear all slicers and filters unless a check says otherwise. Money must match to the cent,
percentages to the decimals shown. Fix the first mismatch before looking at later ones, because
later checks often depend on earlier ones.

If a value does not match, send the check ID, the value Power BI shows, the expected value and a
screenshot of the visual, and we will debug it together. The usual causes are in BUILD_GUIDE.md,
section 9.

## V01. Totals (cards, no filters)

| Measure | Expected |
|---|---|
| Orders Placed | 99,441 |
| Delivered Orders | 96,478 |
| Delivered Revenue | 13,221,498.11 |
| Delivered Freight | 2,198,275.64 |
| Avg Order Value | 137.04 |
| Orders With Delay | 96,470 |
| Late Orders | 6,534 |
| Late Rate % | 6.8% (6.77% with 2 decimals) |
| Avg Delay Days | -11.9 (-11.88) |
| Reviewed Orders | 95,832 |
| Avg Review Score | 4.16 |
| Low Review Share % | 12.8% (12.81%) |
| Five Star Share % | 59.2% (59.22%) |
| Buyers | 93,358 |
| Repeat Buyers | 2,801 |
| Repeat Rate % | 3.00% |
| Items Sold | 110,197 |
| Item Revenue | 13,221,498.11 |
| Item Freight | 2,198,275.64 |
| Freight % of Price | 16.6% (16.63%) |
| Payments Count | 100,756 |
| Payment Value | 15,422,461.77 |
| Avg Payment Value | 153.07 |
| Orders Paid With 2+ Payment Types | 2,182 |

Source: raw Kaggle files, recomputed independently; Delivered Revenue, Item Revenue, Late Orders,
Repeat Buyers and the payment figures also appear in the SQL results (queries 01, 03, 05, 06, 10).
Note: Delivered Revenue (order grain) and Item Revenue (item grain) must be identical.

## V02. Monthly trend (table: dim_date[year_month] with a visual filter 2017-01 to 2018-08)

Columns: [Orders Placed], [Delivered Orders], [Delivered Revenue], [Delivered Freight],
[Avg Order Value], [Revenue MoM %]. The 20 rows must equal `docs/analysis/01_monthly_revenue_orders.csv`.
Spot checks:

| Month | Orders placed | Delivered orders | Delivered revenue | Freight | Avg order value | MoM growth |
|---|---|---|---|---|---|---|
| 2017-01 | 800 | 750 | 111,798.36 | 15,684.01 | 149.06 | blank |
| 2017-02 | 1,780 | 1,653 | 234,223.40 | 37,015.92 | 141.70 | 109.5% |
| 2017-03 | 2,682 | 2,546 | 359,198.85 | 55,132.10 | 141.08 | 53.4% |
| 2017-11 | 7,544 | 7,289 | 987,765.37 | 165,598.83 | 135.51 | 52.4% |
| 2018-03 | 7,211 | 7,003 | 953,356.25 | 167,241.99 | 136.14 | 15.4% |
| 2018-08 | 6,512 | 6,351 | 838,576.64 | 146,915.00 | 132.04 | -3.4% |

January 2017 must show blank growth. Restrict the dates to February 1–15, 2017. Delivered
revenue must show **R$151,547.82** and MoM growth must stay blank because the month is partial.
Then clear the test filter.

On Overview, change the trend slicer to January–August 2018. The monthly visuals should
respond while the all-period cards remain at **96,478 delivered orders** and **R$13,221,498.11**.
Clear the slicer and confirm the monthly visuals still cover exactly January 2017–August 2018.

## V03. Year over year (card visuals; set the date slicer to 2018-01-01 .. 2018-08-31)

| Measure | Expected |
|---|---|
| Delivered Revenue | 7,218,125.12 |
| Revenue Same Period LY | 2,993,456.13 |
| Revenue YoY % | 141.1% |
| Orders Placed | 53,991 |
| Orders Same Period LY | 22,968 |
| Orders YoY % | 135.1% |

Source: query 02. On Overview, confirm both fixed YoY cards keep the values above when the
trend slicer changes. In the monthly table, September 2017 must show blank YoY because its
prior-year month was a launch month. A partial selection such as January 1–15, 2018 must also
show blank YoY. Clear the test filters afterwards.

## V04. Revenue by delivery month (table: dim_date[year_month], visual filter 2017-01 to 2018-08)

| Month | Delivered Revenue (by purchase month) | Revenue by Delivery Month |
|---|---|---|
| 2017-11 | 987,765.37 | 651,457.52 |
| 2018-03 | 953,356.25 | 892,100.11 |
| 2018-08 | 838,576.64 | 1,141,791.54 |

Source: raw Kaggle files (delivered date month vs purchase month). The two columns differ because
an order is placed in one month and arrives later. 8 delivered orders (1,249.18 of revenue) have no
delivery date; they appear only in a (Blank) row if the table is not filtered.

## V05. Categories (table: dim_product[category_name_english]; clear all filters)

The full table must equal `docs/analysis/03_category_performance.csv` (74 rows) and, for the freight
columns, `04_category_freight_burden.csv`. Spot checks:

| Category | Items sold | Item revenue | Revenue share % | Revenue rank | Cumulative share % |
|---|---|---|---|---|---|
| health_beauty | 9,465 | 1,233,131.72 | 9.33% | 1 | 9.33% |
| watches_gifts | 5,859 | 1,166,176.98 | 8.82% | 2 | 18.15% |
| bed_bath_table | 10,953 | 1,023,434.76 | 7.74% | 3 | 25.89% |
| toys | 4,030 | 471,286.48 | 3.56% | 10 | 62.43% |

| Category | Items sold | Freight % of Price | Freight % of Price Min 100 Items |
|---|---|---|---|
| christmas_supplies | 150 | 36.5% | 36.5% (rank 1 among categories with 100+ items) |
| home_comfort_2 | 30 | 54.0% | blank (fewer than 100 items) |

On the Top 20 Pareto visual, confirm the last category is `small_appliances` and cumulative
share ends at **84.06%** of all category revenue. The [Revenue Share %] rows in an unfiltered
category table should sum to 100% before display rounding.

## V06. States (table: dim_customer[state]; clear all filters)

The table must equal `docs/analysis/08_state_delivery_performance.csv` (27 rows). Spot checks:

| State | Delivered Orders | Late Orders | Late Rate % | Late Rate % Min 300 Orders | Avg Review Score |
|---|---|---|---|---|---|
| AL | 397 | 85 | 21.4% | 21.4% | 3.85 |
| SP | 40,501 | 1,820 | 4.5% | 4.5% | 4.25 |
| AM | 145 | 4 | 2.8% | blank (fewer than 300 orders) | 4.24 |

## V07. Delay buckets (table: fact_orders[delay_bucket], filter: not blank)

Columns: [Reviewed Orders], [Avg Review Score], [Low Review Share %], [Five Star Share %]. Must equal
`docs/analysis/05_delay_vs_review.csv` rows 1 to 5:

| Bucket | Reviewed orders | Avg review score | Low review share | Five star share |
|---|---|---|---|---|
| 10+ days early | 61,523 | 4.32 | 8.9% | 64.0% |
| 1-9 days early | 26,640 | 4.23 | 10.0% | 58.9% |
| on the estimated date | 1,280 | 4.03 | 12.4% | 50.6% |
| 1-7 days late | 3,600 | 2.71 | 49.4% | 23.9% |
| 8+ days late | 2,781 | 1.70 | 79.3% | 7.0% |

The exact average of the '1-7 days late' bucket is 2.715, so Power BI may display 2.71 or 2.72; both
are correct (the SQL shows 2.71 because SQLite rounds the binary value).

## V08. Payments by type (table: fact_order_payments[payment_type]; clear all filters)

| Type | Payments Count | Payments Share % | Payment Value | Payment Value Share % |
|---|---|---|---|---|
| credit_card | 74,586 | 74.03% | 12,101,094.88 | 78.46% |
| boleto | 19,191 | 19.05% | 2,769,932.58 | 17.96% |
| voucher | 5,493 | 5.45% | 343,013.19 | 2.22% |
| debit_card | 1,486 | 1.47% | 208,421.12 | 1.35% |

Source: query 10. There is no row for payment type 'unknown' because no delivered order uses it.

Set a state slicer to **SP**. Credit-card value must be **R$4,507,165.14** and its share must
be **78.11%** of the state's **R$5,770,266.19** in delivered payments. Clear the state slicer
afterwards. This check catches a denominator that discards customer filters.

## V09. Credit card installments (table: fact_order_payments[installment_group], filter payment_type = credit_card)

| Group | Payments Count | Payments Share % | Payment Value Share % |
|---|---|---|---|
| 1 installment (or none) | 24,761 | 24.58% | 15.35% |
| 2-3 installments | 22,239 | 22.07% | 19.27% |
| 4-6 installments | 15,790 | 15.67% | 18.48% |
| 7-10 installments | 11,467 | 11.38% | 24.60% |
| 11+ installments | 329 | 0.33% | 0.77% |

Shares use all delivered payments within the current date and customer scope. The credit-card
filter limits the installment chart's numerator. On the report page, click a payment type and
then an installment group. The separate **Orders Paid With 2+ Payment Types** card must remain
at **2,182** with date and customer filters cleared.

## V10. Repeat buyers and return rates

| Item | Expected |
|---|---|
| [Buyers] | 93,358 |
| [Repeat Buyers] | 2,801 |
| [Repeat Rate %] | 3.00% |
| [Return Within 30 Days %] | 0.63% |
| [Return Within 90 Days %] | 1.28% |
| [Return Within 180 Days %] | 1.96% |

The DAX measures use the pooled SQL result for first purchases from January 2017 through August
2018. On the Validation page, apply a state or date filter and confirm the cohort cards keep the
values above while the buyer counts change.

## V11. A filter test (proves the grain logic)

Select state **SP** in a slicer. Expect **40,501** delivered orders and a **4.5%** late rate.
Then select `health_beauty` in a category slicer. [Item Revenue] must show **R$453,916.48**,
while [Delivered Orders] stays at **40,501** and [Late Rate %] stays at **4.5%**. Clear both
slicers afterwards. These results check that category filters reach item measures and state
filters reach both order and item measures.

## Sign-off

On November 30, 2026, Power BI Desktop 2.160.1151.0 (64-bit) ran **Query 2** from the reopened
`olist_dashboard.pbix`. All 999 numerical comparisons passed across V01–V11. **Query 1**
also passed its 20 targeted checks and reported 44 saved measures.

| Check | Comparisons | Failures |
|---|---:|---:|
| V01 | 24 | 0 |
| V02 | 122 | 0 |
| V03 | 8 | 0 |
| V04 | 41 | 0 |
| V05 | 520 | 0 |
| V06 | 216 | 0 |
| V07 | 20 | 0 |
| V08 | 20 | 0 |
| V09 | 17 | 0 |
| V10 | 8 | 0 |
| V11 | 3 | 0 |

Desktop rendered all three pages after reopening. Moving the Overview date slicer changed the
monthly visuals and preserved the all-period and fixed comparison cards. Narrowing the product
date range updated the category table and all three rankings. Selecting a payment method or an
installment group preserved the mixed-payment count at 2,182. The saved report
opens on Executive Overview with the trend window set to January 2017–August 2018, the product
date slicer set to all dates, and the Validation page hidden.

The portable source setup was also verified in Desktop. One `RepositoryRoot` value pointed the
report to all eight CSVs in a second folder with the same relative layout. Both saved DAX
queries passed after refresh from that folder and again in the reopened PBIX saved with the
current checkout as its default.
