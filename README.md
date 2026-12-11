# Olist Analytics Pipeline

End-to-end analytics project built on the public Olist Brazilian e-commerce dataset.

[Project showcase](https://piyush-jaloniya.github.io/olist-ecommerce-analytics/) · [Screenshot gallery](https://piyush-jaloniya.github.io/olist-ecommerce-analytics/#screenshots) · [Run the dashboard locally](#run-the-dashboard)

Among delivered orders with a review and valid delivery timing, orders that arrived at least
one day late averaged **2.27 out of 5**. Orders delivered on time or early averaged **4.29 out of 5**.
The share of one- or two-star reviews was **62.4%** for late orders and **9.3%** for on-time or
early orders. [Delivery query](sql/analysis/05_delay_vs_review.sql) · [Results](docs/analysis/05_delay_vs_review.csv)

```text
Raw Kaggle CSVs
      |
      v
Python ETL and validation
      |
      v
SQLite staging database
      |
      v
Validated SQLite star schema
      |
      +--> SQL analysis CSVs
      +--> Interactive HTML/CSS/JavaScript dashboard
      `--> Power BI Desktop report
```

## What is included

- Modular Python extraction, transformation, validation, loading, and reconciliation.
- SQLite star schema with order-, item-, payment-, customer-, product-, seller-, and date-level
  grains.
- Ten read-only SQL analyses covering revenue trends, year-over-year growth, category and freight
  performance, delivery/reviews, repeat buyers, cohorts, states, sellers, and payments.
- Responsive static dashboard with three interactive views:
  - Overview
  - Products & categories
  - Customers & delivery
- Power BI Desktop report with three pages and a reproducible model and DAX handoff.

## Dashboard previews

The showcase gallery includes the web dashboard and all three Power BI report pages. Use
**Open original** if full-size zoom clips the left edge of a screenshot. At a 320px viewport,
the showcase's KPI strip can cause slight horizontal scrolling.

### Web dashboard

![Web dashboard with delivered revenue, order KPIs, and monthly trends](docs/screenshots/web-overview.jpg)

### Power BI Executive Overview

![Power BI Executive Overview with headline KPIs and revenue trends](docs/screenshots/powerbi-overview.png)

### Power BI Products & Categories

![Power BI category revenue rankings, Pareto chart, and freight burden](docs/screenshots/powerbi-products.png)

### Power BI Customers & Delivery

![Power BI repeat buyers, cohort returns, delivery performance, and payment mix](docs/screenshots/powerbi-customers.png)

## Setup

Use Python 3.11.9 and place the nine CSV files from the [Brazilian E-Commerce Public Dataset by
Olist](https://www.kaggle.com/olistbr/brazilian-ecommerce) in `data/raw/`. Olist publishes the
dataset under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The raw
files, processed databases, and generated Power BI exports are local files.

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Run the pipeline from the repository root:

```powershell
python run_pipeline.py profile
python run_pipeline.py etl
python run_pipeline.py model
python run_pipeline.py analyze
python run_pipeline.py dashboard
```

The `etl` stage builds and reconciles staging outputs before publishing them. If a file replacement
fails during publication, it restores the previous files. If the process stops before publication
finishes, the next `etl` or `model` run restores the previous staging state before continuing.
The `model` stage atomically replaces the star database only after its reconciliation checks pass.
`analyze` and `dashboard` open the star database read-only.

## Run the dashboard

After running the `dashboard` stage, serve the `frontend` directory over HTTP:

```powershell
python -m http.server 8000 --bind 127.0.0.1 --directory frontend
```

Open <http://127.0.0.1:8000/>. If the address times out, try
`python -m http.server 8765 --bind ::1 --directory frontend` and open <http://[::1]:8765/>.
The dashboard loads the generated JSON over HTTP.

Chart.js is vendored in `frontend/js/vendor/`, so the dashboard works offline once the
repository is downloaded. The data files in `frontend/data/` are generated from the same
validated SQL definitions used by the analysis CSVs and the Power BI report.

## Open the Power BI report

If you have a local copy of `powerbi/olist_dashboard.pbix`, open it in Power BI Desktop on
Windows. The saved report opens on Executive Overview and includes its imported data.
To recreate it from the portfolio repo, follow the
[build guide](powerbi/BUILD_GUIDE.md) and [DAX measures](powerbi/measures.dax).

To regenerate the data for a refresh, run these commands from the repository root:

```powershell
python run_pipeline.py etl
python run_pipeline.py model
python run_pipeline.py analyze
python run_pipeline.py export
```

The export stage writes seven model CSVs under `data/processed/powerbi/`. The analyze stage
writes the cohort CSV under `docs/analysis/`. In Desktop, choose **Home → Transform data ▼ →
Edit parameters** and set `RepositoryRoot` to the folder containing `run_pipeline.py`. This
one setting locates all eight CSVs. Apply the change and refresh. See the
[build guide](powerbi/BUILD_GUIDE.md) and [validation results](powerbi/VALIDATION.md).

## Verified headline findings

- 96,478 delivered orders generated R$13,221,498.11 in item-price revenue.
- January-August 2018 orders grew 135.1% and delivered revenue grew 141.1% versus 2017.
- Repeat buyers were 2,801 of 93,358 buyers (3.0%), based on buyers with at least two delivered
  orders. This includes additional orders within 24 hours of the first order. The separate cohort
  analysis measures returns within 30, 90, and 180 days and excludes those first-24-hour orders.
  [Repeat-buyer query](sql/analysis/06_repeat_rate.sql) · [Cohort query](sql/analysis/07_cohort_retention.sql)
- The top ten categories generated 62.43% of delivered revenue.
- Credit cards represented 78.46% of delivered payment value.

## Validation

The project has no dependency on a web framework. Focused regression tests use the Python standard
library:

```powershell
python -m unittest discover -s tests -v
```

The tests cover dashboard export row counts, headline totals, parity with the analysis CSVs,
missing-database handling, item-price and freight validation, and recovery from a failed staging
refresh. Only the two dashboard integration tests require a local star database.

## Project documentation

- `docs/README.md` — dashboard usage
- `docs/data_quality_report.md` — raw-data profiling
- `docs/star_schema.md` — model grain, columns, and ER diagram
- `powerbi/BUILD_GUIDE.md` — Power BI refresh and rebuild instructions
- `powerbi/VALIDATION.md` — Power BI reconciliation checklist
- [AGENTS.md](AGENTS.md) and [CLAUDE.md](CLAUDE.md) — project context and verified status
