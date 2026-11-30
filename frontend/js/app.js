const DATA_FILES = [
  "overview",
  "monthly",
  "yoy",
  "categories",
  "category_freight",
  "delivery_delay",
  "repeat",
  "cohort",
  "states",
  "sellers",
  "payment_mix",
];

const state = {
  data: {},
  charts: {},
  view: "overview",
  year: "all",
  category: "all",
  metadata: null,
  categorySearch: "",
  categoryLimit: "20",
  stateSearch: "",
  stateSort: "late",
  stateLimit: "10",
  sellerSearch: "",
  sellerSort: "late",
  sellerLimit: "10",
};

const currency = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 2,
});
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const twoDecimals = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

function value(row, key) {
  return Number(row?.[key] ?? 0);
}

function formatCurrency(input) {
  return currency.format(value({ input }, "input"));
}

function searchRows(rows, search, textFields) {
  const normalize = (input) => displayName(input).toLowerCase().trim().replace(/\s+/g, " ");
  const query = normalize(search);
  return query ? rows.filter((row) => textFields.some((field) =>
    normalize(row[field]).includes(query))) : rows;
}

function limitRows(rows, limit) {
  return limit === "all" ? rows : rows.slice(0, Number(limit));
}

function sortRows(rows, key) {
  return [...rows].sort((left, right) => {
    if (left[key] == null) return right[key] == null ? 0 : 1;
    if (right[key] == null) return -1;
    return right[key] - left[key];
  });
}

function formatPercent(input) {
  return input == null ? "—" : `${oneDecimal.format(input)}%`;
}

function formatNumber(input) {
  return number.format(value({ input }, "input"));
}

function formatPrecisePercent(input) {
  return `${twoDecimals.format(input)}%`;
}

function displayName(input) {
  return String(input ?? "").replaceAll("_", " ");
}

function setText(id, text) {
  const element = document.getElementById(id);
  if (element) element.textContent = text;
}

async function loadData() {
  const entries = await Promise.all(
    DATA_FILES.map(async (name) => {
      const response = await fetch(`data/${name}.json`);
      if (!response.ok) {
        throw new Error(`Could not load data/${name}.json (${response.status})`);
      }
      return [name, await response.json()];
    }),
  );
  state.data = Object.fromEntries(entries);
  const metadataResponse = await fetch("data/metadata.json");
  if (!metadataResponse.ok) {
    throw new Error(`Could not load data/metadata.json (${metadataResponse.status})`);
  }
  state.metadata = await metadataResponse.json();
  const generated = new Date(state.metadata.generated_at_utc);
  setText(
    "refresh-note",
    `Data refreshed ${Number.isNaN(generated.getTime()) ? "recently" : generated.toLocaleString()}`,
  );
}

function filteredMonthly() {
  return state.data.monthly.filter((row) =>
    state.year === "all" || row.year_month.startsWith(state.year),
  );
}

function filteredCategories() {
  if (state.category === "all") return state.data.categories;
  return state.data.categories.filter((row) => row.category === state.category);
}

function destroyCharts() {
  Object.values(state.charts).forEach((chart) => chart.destroy());
  state.charts = {};
}

function baseChartOptions() {
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 350 },
    plugins: {
      legend: { labels: { usePointStyle: true, boxWidth: 8, color: "#667085" } },
      tooltip: { mode: "index", intersect: false },
    },
    scales: {
      x: { grid: { display: false }, ticks: { color: "#667085" } },
      y: { grid: { color: "#edf0f5" }, ticks: { color: "#667085" } },
    },
  };
}

function createChart(id, config, rowHeading, ...formatters) {
  const canvas = document.getElementById(id);
  if (!canvas) return;
  const card = canvas.closest(".chart-card");
  const heading = card.querySelector("h3");
  heading.id = `${id}-title`;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-labelledby", heading.id);

  let table = card.querySelector(".chart-data table");
  if (!table) {
    const details = document.createElement("details");
    details.className = "chart-data";
    const summary = document.createElement("summary");
    summary.textContent = "View chart data";
    summary.setAttribute("aria-label", `View chart data for ${heading.textContent}`);
    const scrollArea = document.createElement("div");
    scrollArea.className = "chart-data-scroll";
    scrollArea.tabIndex = 0;
    scrollArea.setAttribute("role", "region");
    scrollArea.setAttribute("aria-labelledby", heading.id);
    table = document.createElement("table");
    table.setAttribute("aria-labelledby", heading.id);
    scrollArea.append(table);
    details.append(summary, scrollArea);
    card.append(details);
  }

  const { labels, datasets } = config.data;
  table.replaceChildren();
  const header = table.createTHead().insertRow();
  for (const text of [rowHeading, ...datasets.map((dataset) => dataset.label)]) {
    const cell = document.createElement("th");
    cell.scope = "col";
    cell.textContent = text;
    header.append(cell);
  }
  const body = table.createTBody();
  labels.forEach((label, index) => {
    const row = body.insertRow();
    const cell = document.createElement("th");
    cell.scope = "row";
    cell.textContent = label;
    row.append(cell);
    datasets.forEach((dataset, series) => {
      const input = dataset.data[index];
      row.insertCell().textContent = input == null ? "Not available" : formatters[series](input);
    });
  });

  state.charts[id] = new Chart(canvas, config);
}

function updateOverview() {
  const overview = state.data.overview[0];
  const rows = filteredMonthly();
  const deliveredRevenue = state.year === "all"
    ? value(overview, "delivered_revenue")
    : rows.reduce((sum, row) => sum + value(row, "delivered_revenue"), 0);
  const deliveredOrders = state.year === "all"
    ? value(overview, "delivered_orders")
    : rows.reduce((sum, row) => sum + value(row, "delivered_orders"), 0);
  const averageOrderValue = state.year === "all"
    ? value(overview, "average_order_value")
    : deliveredOrders ? deliveredRevenue / deliveredOrders : 0;

  setText("revenue-kpi", formatCurrency(deliveredRevenue));
  setText("orders-kpi", formatNumber(deliveredOrders));
  setText("aov-kpi", formatCurrency(averageOrderValue));
  setText("repeat-kpi", formatPercent((value(overview, "repeat_buyers") / value(overview, "buyers")) * 100));
  setText("late-kpi", formatPercent(value(overview, "late_rate_pct")));

  createChart("trend-chart", {
    type: "line",
    data: {
      labels: rows.map((row) => row.year_month),
      datasets: [
        {
          label: "Revenue",
          data: rows.map((row) => value(row, "delivered_revenue")),
          borderColor: "#2864dc",
          backgroundColor: "rgba(40, 100, 220, 0.12)",
          fill: true,
          tension: 0.3,
          yAxisID: "revenue",
        },
        {
          label: "Delivered orders",
          data: rows.map((row) => value(row, "delivered_orders")),
          borderColor: "#159570",
          tension: 0.3,
          yAxisID: "orders",
        },
      ],
    },
    options: {
      ...baseChartOptions(),
      scales: {
        revenue: {
          position: "left",
          grid: { color: "#edf0f5" },
          ticks: { color: "#667085", callback: (input) => formatCurrency(input) },
        },
        orders: {
          position: "right",
          grid: { drawOnChartArea: false },
          ticks: { color: "#667085", callback: (input) => compact.format(input) },
        },
      },
    },
  }, "Purchase month", formatCurrency, formatNumber);

  const yoyRows = state.data.yoy;
  const latestYoy = yoyRows[yoyRows.length - 1];
  setText("yoy-summary", `Orders placed ${formatPercent(latestYoy.orders_growth_pct)} growth · Delivered revenue ${formatPercent(latestYoy.revenue_growth_pct)} growth`);
  createChart("yoy-chart", {
    type: "bar",
    data: {
      labels: yoyRows.map((row) => row.year),
      datasets: [
        {
          label: "Delivered revenue",
          data: yoyRows.map((row) => value(row, "delivered_revenue")),
          backgroundColor: ["#b9cdfd", "#2864dc"],
          borderRadius: 6,
          order: 1,
          yAxisID: "revenue",
        },
        {
          label: "Delivered revenue growth",
          type: "line",
          data: yoyRows.map((row) => row.revenue_growth_pct),
          borderColor: "#f0a202",
          pointBackgroundColor: "#f0a202",
          pointRadius: 5,
          yAxisID: "growth",
        },
        {
          label: "Orders placed growth",
          type: "line",
          data: yoyRows.map((row) => row.orders_growth_pct),
          borderColor: "#159570",
          pointBackgroundColor: "#159570",
          pointStyle: "rectRot",
          pointRadius: 5,
          yAxisID: "growth",
        },
      ],
    },
    options: {
      ...baseChartOptions(),
      scales: {
        revenue: {
          position: "left",
          grid: { color: "#edf0f5" },
          ticks: { color: "#667085", callback: (input) => formatCurrency(input) },
        },
        growth: {
          position: "right",
          min: 0,
          grid: { drawOnChartArea: false },
          ticks: { color: "#667085", callback: (input) => formatPercent(input) },
        },
      },
      plugins: {
        ...baseChartOptions().plugins,
        tooltip: { ...baseChartOptions().plugins.tooltip, callbacks: {
          label: ({ dataset, raw }) => `${dataset.label}: ${dataset.yAxisID === "growth" ? formatPercent(raw) : formatCurrency(raw)}`,
        } },
      },
    },
  }, "Year", formatCurrency, formatPercent, formatPercent);

  const paymentRows = state.data.payment_mix.filter((row) => row.section_order === 1);
  createChart("payment-chart", {
    type: "doughnut",
    data: {
      labels: paymentRows.map((row) => displayName(row.payment_group)),
      datasets: [{
        label: "Payment value",
        data: paymentRows.map((row) => value(row, "payment_value")),
        backgroundColor: ["#2864dc", "#159570", "#f0a202", "#8d5be8", "#98a2b3"],
        borderWidth: 0,
      }],
    },
    options: {
      ...baseChartOptions(),
      scales: {},
      plugins: {
        ...baseChartOptions().plugins,
        tooltip: { callbacks: { label: (context) => `${context.label}: ${formatCurrency(context.raw)}` } },
      },
    },
  }, "Payment type", formatCurrency);

  const paymentTable = document.getElementById("payment-detail-table");
  paymentTable.replaceChildren();
  state.data.payment_mix.forEach((row) => appendRow(paymentTable, [
    row.section,
    displayName(row.payment_group),
    formatNumber(row.orders),
    formatNumber(row.payments),
    `${twoDecimals.format(row.pct_of_payments)}%`,
    formatCurrency(row.payment_value),
    `${twoDecimals.format(row.pct_of_value)}%`,
    formatCurrency(row.avg_payment_value),
  ]));

  const delayRows = state.data.delivery_delay.filter((row) => value(row, "bucket_order") <= 5);
  createChart("delay-chart", {
    type: "bar",
    data: {
      labels: delayRows.map((row) => row.delay_bucket),
      datasets: [{
        label: "Average review score",
        data: delayRows.map((row) => value(row, "avg_review_score")),
        backgroundColor: ["#159570", "#55b99b", "#f0a202", "#e76f51", "#b42318"],
        borderRadius: 6,
      }],
    },
    options: {
      ...baseChartOptions(),
      scales: {
        ...baseChartOptions().scales,
        y: { min: 0, max: 5, ticks: { stepSize: 1, color: "#667085" }, grid: { color: "#edf0f5" } },
      },
    },
  }, "Delivery timing", twoDecimals.format);

  renderCategoryTable("overview-category-table", filteredCategories().slice(0, 10));
  setText(
    "overview-category-summary",
    state.category === "all" ? "Top 10 categories by delivered revenue" : "Selected category",
  );
}

function updateProducts() {
  const categories = filteredCategories();
  const allCategories = state.data.categories;
  const topCategory = allCategories[0];
  const topTenShare = allCategories.slice(0, 10).at(-1).cumulative_share_pct;
  const freightRows = state.data.category_freight.filter((row) => value(row, "meets_min_volume") === 1);
  const highestFreight = [...freightRows].sort((a, b) => value(b, "freight_pct_of_price") - value(a, "freight_pct_of_price"))[0];
  const selected = categories[0] || topCategory;

  setText("top-category-kpi", displayName(topCategory.category));
  setText("top-category-detail", `${formatCurrency(topCategory.revenue)} · ${formatPercent(topCategory.revenue_share_pct)} share`);
  setText("pareto-kpi", formatPercent(topTenShare));
  setText("freight-kpi", displayName(highestFreight.category));
  setText("freight-detail", `${formatPercent(highestFreight.freight_pct_of_price)} of item price`);
  setText("category-count-kpi", formatNumber(allCategories.length));

  const categoryRows = allCategories.slice(0, 15);
  createChart("category-chart", {
    type: "bar",
    data: {
      labels: categoryRows.map((row) => displayName(row.category)),
      datasets: [
        {
          label: "Revenue",
          data: categoryRows.map((row) => value(row, "revenue")),
          backgroundColor: "#2864dc",
          borderRadius: 5,
          order: 1,
          yAxisID: "revenue",
        },
        {
          label: "Cumulative share",
          type: "line",
          data: categoryRows.map((row) => row.cumulative_share_pct),
          borderColor: "#f0a202",
          pointBackgroundColor: "#f0a202",
          tension: 0.25,
          yAxisID: "share",
        },
      ],
    },
    options: {
      ...baseChartOptions(),
      scales: {
        x: { type: "category", grid: { display: false }, ticks: { color: "#667085", maxRotation: 45 } },
        revenue: { axis: "y", position: "left", beginAtZero: true, grid: { color: "#edf0f5" }, ticks: { color: "#667085", callback: (input) => `R$${compact.format(input)}` } },
        share: { axis: "y", position: "right", grid: { drawOnChartArea: false }, min: 0, max: 100, ticks: { color: "#667085", callback: (input) => formatPercent(input) } },
      },
      plugins: {
        ...baseChartOptions().plugins,
        tooltip: { ...baseChartOptions().plugins.tooltip, callbacks: {
          label: ({ dataset, raw }) => `${dataset.label}: ${dataset.yAxisID === "share" ? `${twoDecimals.format(raw)}%` : formatCurrency(raw)}`,
        } },
      },
    },
  }, "Category", formatCurrency, formatPrecisePercent);

  const freightChartRows = [...freightRows]
    .sort((a, b) => value(b, "freight_pct_of_price") - value(a, "freight_pct_of_price"))
    .slice(0, 10);
  createChart("freight-chart", {
    type: "bar",
    data: {
      labels: freightChartRows.map((row) => displayName(row.category)),
      datasets: [{
        label: "Freight / price",
        data: freightChartRows.map((row) => value(row, "freight_pct_of_price")),
        backgroundColor: "#e76f51",
        borderRadius: 5,
      }],
    },
    options: {
      ...baseChartOptions(),
      indexAxis: "y",
      scales: {
        ...baseChartOptions().scales,
        x: { min: 0, grid: { color: "#edf0f5" }, ticks: { color: "#667085", callback: (input) => formatPercent(input) } },
      },
    },
  }, "Category", formatPercent);

  createChart("selected-category-chart", {
    type: "bar",
    data: {
      labels: ["Revenue", "Freight"],
      datasets: [{
        label: displayName(selected.category),
        data: [value(selected, "revenue"), value(selected, "freight")],
        backgroundColor: ["#2864dc", "#e76f51"],
        borderRadius: 6,
      }],
    },
    options: {
      ...baseChartOptions(),
      scales: {
        ...baseChartOptions().scales,
        y: { grid: { color: "#edf0f5" }, ticks: { color: "#667085", callback: (input) => formatCurrency(input) } },
      },
    },
  }, "Metric", formatCurrency);

  const matches = searchRows(categories, state.categorySearch, ["category"]);
  const tableRows = limitRows(matches, state.categoryLimit);
  renderCategoryTable("products-category-table", tableRows, true);
  setText(
    "products-category-summary",
    matches.length ? `Showing ${tableRows.length} of ${matches.length} ${matches.length === 1 ? "category" : "categories"}` : "No matching categories",
  );
}

function updateCustomers() {
  const overview = state.data.overview[0];
  const allCohorts = state.data.cohort.find((row) => row.cohort_month === "ALL COHORTS");
  const qualifiedStates = state.data.states.filter((row) => value(row, "meets_min_volume") === 1);
  const worstState = qualifiedStates[0];

  setText("repeat-buyers-kpi", formatNumber(overview.repeat_buyers));
  setText("repeat-buyers-detail", `${formatPercent((value(overview, "repeat_buyers") / value(overview, "buyers")) * 100)} of ${formatNumber(overview.buyers)} buyers`);
  setText("return-30-kpi", formatPercent(value(allCohorts, "return_rate_30d_pct")));
  setText("return-180-kpi", formatPercent(value(allCohorts, "return_rate_180d_pct")));
  setText("worst-state-kpi", worstState.customer_state);
  setText("worst-state-detail", `${formatPercent(worstState.late_rate_pct)} late · ${formatNumber(worstState.delivered_orders)} orders`);

  const repeatRows = state.data.repeat.filter((row) => value(row, "bucket_order") <= 5);
  createChart("repeat-chart", {
    type: "bar",
    data: {
      labels: repeatRows.map((row) => row.orders_per_person),
      datasets: [{
        label: "People",
        data: repeatRows.map((row) => value(row, "people")),
        backgroundColor: "#2864dc",
        borderRadius: 6,
      }],
    },
    options: {
      ...baseChartOptions(),
      scales: {
        ...baseChartOptions().scales,
        y: { grid: { color: "#edf0f5" }, ticks: { color: "#667085", callback: (input) => compact.format(input) } },
      },
    },
  }, "Orders per person", formatNumber);

  const cohortRows = state.data.cohort.filter((row) => row.cohort_month !== "ALL COHORTS");
  createChart("cohort-chart", {
    type: "line",
    data: {
      labels: cohortRows.map((row) => row.cohort_month),
      datasets: [
        { label: "30 days", data: cohortRows.map((row) => row.return_rate_30d_pct), borderColor: "#2864dc", tension: 0.25 },
        { label: "90 days", data: cohortRows.map((row) => row.return_rate_90d_pct), borderColor: "#159570", tension: 0.25 },
        { label: "180 days", data: cohortRows.map((row) => row.return_rate_180d_pct), borderColor: "#f0a202", tension: 0.25 },
      ],
    },
    options: {
      ...baseChartOptions(),
      scales: {
        ...baseChartOptions().scales,
        y: { min: 0, grid: { color: "#edf0f5" }, ticks: { color: "#667085", callback: (input) => formatPercent(input) } },
      },
    },
  }, "First-order month", formatPrecisePercent, formatPrecisePercent, formatPrecisePercent);

  const stateChartRows = qualifiedStates.slice(0, 10);
  createChart("state-chart", {
    type: "bar",
    data: {
      labels: stateChartRows.map((row) => row.customer_state),
      datasets: [{
        label: "Late rate",
        data: stateChartRows.map((row) => value(row, "late_rate_pct")),
        backgroundColor: "#e76f51",
        borderRadius: 5,
      }],
    },
    options: {
      ...baseChartOptions(),
      indexAxis: "y",
      scales: {
        ...baseChartOptions().scales,
        x: { min: 0, grid: { color: "#edf0f5" }, ticks: { color: "#667085", callback: (input) => formatPercent(input) } },
      },
    },
  }, "Customer state", formatPercent);

  const delayRows = state.data.delivery_delay.filter((row) => value(row, "bucket_order") <= 5);
  createChart("customer-delay-chart", {
    type: "bar",
    data: {
      labels: delayRows.map((row) => row.delay_bucket),
      datasets: [{
        label: "Average review score",
        data: delayRows.map((row) => value(row, "avg_review_score")),
        backgroundColor: ["#159570", "#55b99b", "#f0a202", "#e76f51", "#b42318"],
        borderRadius: 6,
      }],
    },
    options: {
      ...baseChartOptions(),
      scales: {
        ...baseChartOptions().scales,
        y: { min: 0, max: 5, ticks: { stepSize: 1, color: "#667085" }, grid: { color: "#edf0f5" } },
      },
    },
  }, "Delivery timing", twoDecimals.format);

  const stateMatches = searchRows(state.data.states, state.stateSearch, ["customer_state"]);
  const sellerMatches = searchRows(state.data.sellers, state.sellerSearch, ["seller_id", "seller_state"]);
  // The SQL exports already sort by late rate with qualified groups first.
  const stateSortColumns = { rate: "late_rate_pct", orders: "delivered_orders", revenue: "revenue_share_pct" };
  const sellerSortColumns = { rate: "late_rate_pct", orders: "delivered_orders", review: "avg_review_score" };
  const filteredStates = state.stateSort === "late" ? stateMatches
    : sortRows(stateMatches, stateSortColumns[state.stateSort]);
  const filteredSellers = state.sellerSort === "late" ? sellerMatches
    : sortRows(sellerMatches, sellerSortColumns[state.sellerSort]);
  renderStateTable(limitRows(filteredStates, state.stateLimit));
  renderSellerTable(limitRows(filteredSellers, state.sellerLimit));
}

function appendRow(table, cells) {
  const row = document.createElement("tr");
  cells.forEach((cell) => {
    const tableCell = document.createElement("td");
    tableCell.textContent = String(cell);
    row.appendChild(tableCell);
  });
  table.appendChild(row);
}

function renderCategoryTable(id, rows, showOrders = false) {
  const table = document.getElementById(id);
  table.replaceChildren();
  rows.forEach((row) => {
    appendRow(table, [
      row.revenue_rank,
      displayName(row.category),
      formatNumber(row.items_sold),
      ...(showOrders ? [formatNumber(row.orders)] : []),
      formatCurrency(row.revenue),
      formatPercent(row.revenue_share_pct),
      formatPercent(value(row, "revenue") ? (value(row, "freight") / value(row, "revenue")) * 100 : 0),
    ]);
  });
}

function renderStateTable(rows) {
  const table = document.getElementById("state-table");
  table.replaceChildren();
  rows.forEach((row) => {
    appendRow(table, [
      row.late_rate_rank ?? "—",
      row.customer_state,
      formatNumber(row.delivered_orders),
      formatPercent(row.late_rate_pct),
      row.avg_delay_days == null ? "—" : `${row.avg_delay_days.toFixed(1)} days`,
      row.avg_review_score == null ? "—" : row.avg_review_score.toFixed(2),
      formatPercent(row.revenue_share_pct),
    ]);
  });
}

function renderSellerTable(rows) {
  const table = document.getElementById("seller-table");
  table.replaceChildren();
  rows.forEach((row) => {
    appendRow(table, [
      row.late_rate_rank ?? "—",
      `${row.seller_id.slice(0, 8)}…`,
      row.seller_state,
      formatNumber(row.delivered_orders),
      formatPercent(row.late_rate_pct),
      row.avg_review_score == null ? "—" : row.avg_review_score.toFixed(2),
    ]);
  });
}

function renderCurrentView() {
  destroyCharts();
  const controlValues = {
    "category-search": state.categorySearch,
    "category-limit": state.categoryLimit,
    "state-search": state.stateSearch,
    "state-sort": state.stateSort,
    "state-limit": state.stateLimit,
    "seller-search": state.sellerSearch,
    "seller-sort": state.sellerSort,
    "seller-limit": state.sellerLimit,
  };
  Object.entries(controlValues).forEach(([id, valueToSet]) => {
    const control = document.getElementById(id);
    if (control) control.value = valueToSet;
  });
  if (state.view === "overview") updateOverview();
  if (state.view === "products") updateProducts();
  if (state.view === "customers") updateCustomers();
  const onOverview = state.view === "overview";
  const onCustomers = state.view === "customers";
  document.getElementById("year-filter").disabled = !onOverview;
  document.getElementById("category-filter").disabled = onCustomers;
  const trendWindow = { all: "Jan 2017–Aug 2018", "2017": "Jan–Dec 2017", "2018": "Jan–Aug 2018" };
  const viewName = onOverview ? "Overview" : onCustomers ? "Customers & delivery" : "Products & categories";
  const categoryScope = !onCustomers && state.category !== "all" ? ` · Category detail: ${displayName(state.category)}` : "";
  const dateScope = onOverview && state.year !== "all" ? ` · Trend selection: ${trendWindow[state.year]}` : " · Full analysis window";
  setText("status", `${viewName}${dateScope}${categoryScope}`);
  setText(
    "scope-note",
    onOverview ? `Purchase-month trend: ${trendWindow[state.year]}` : "All delivered orders · full analysis window",
  );
}

function selectView(view) {
  state.view = view;
  document.querySelectorAll(".nav-button").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
  document.querySelectorAll(".dashboard-page").forEach((page) => {
    page.hidden = page.id !== `${view}-page`;
  });
  renderCurrentView();
}

function populateCategoryFilter() {
  const select = document.getElementById("category-filter");
  state.data.categories.forEach((row) => {
    const option = document.createElement("option");
    option.value = row.category;
    option.textContent = displayName(row.category);
    select.appendChild(option);
  });
}

function bindEvents() {
  document.querySelectorAll(".nav-button").forEach((button) => {
    button.addEventListener("click", () => selectView(button.dataset.view));
  });
  document.getElementById("year-filter").addEventListener("change", (event) => {
    state.year = event.target.value;
    renderCurrentView();
  });
  document.getElementById("category-filter").addEventListener("change", (event) => {
    state.category = event.target.value;
    renderCurrentView();
  });
  document.getElementById("reset-filters").addEventListener("click", () => {
    state.year = "all";
    state.category = "all";
    state.categorySearch = "";
    state.categoryLimit = "20";
    state.stateSearch = "";
    state.stateSort = "late";
    state.stateLimit = "10";
    state.sellerSearch = "";
    state.sellerSort = "late";
    state.sellerLimit = "10";
    document.getElementById("year-filter").value = "all";
    document.getElementById("category-filter").value = "all";
    document.getElementById("category-search").value = "";
    document.getElementById("category-limit").value = "20";
    document.getElementById("state-search").value = "";
    document.getElementById("state-sort").value = "late";
    document.getElementById("state-limit").value = "10";
    document.getElementById("seller-search").value = "";
    document.getElementById("seller-sort").value = "late";
    document.getElementById("seller-limit").value = "10";
    renderCurrentView();
  });
  const rerenderOnInput = (id, property) => {
    document.getElementById(id).addEventListener("input", (event) => {
      state[property] = event.target.value;
      renderCurrentView();
    });
    document.getElementById(id).addEventListener("change", (event) => {
      state[property] = event.target.value;
      renderCurrentView();
    });
  };
  rerenderOnInput("category-search", "categorySearch");
  rerenderOnInput("category-limit", "categoryLimit");
  rerenderOnInput("state-search", "stateSearch");
  rerenderOnInput("state-sort", "stateSort");
  rerenderOnInput("state-limit", "stateLimit");
  rerenderOnInput("seller-search", "sellerSearch");
  rerenderOnInput("seller-sort", "sellerSort");
  rerenderOnInput("seller-limit", "sellerLimit");
}

async function start() {
  try {
    if (typeof Chart === "undefined") {
      throw new Error("Chart library did not load. Check the dashboard network connection.");
    }
    await loadData();
    populateCategoryFilter();
    bindEvents();
    selectView("overview");
  } catch (error) {
    const status = document.getElementById("status");
    status.classList.add("error");
    status.textContent = error.message;
  }
}

start();
