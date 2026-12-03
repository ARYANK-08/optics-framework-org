// Rolls the live numbers into place once, like an odometer, then pages the /leaderboard table.
// The page number lives in ?page= so a link opens on it.
(function () {
  const ROLL_MS = 1500;
  const DIGIT_STAGGER_MS = 90;
  const SPINS = 2;
  const DIGIT_HEIGHT_EM = 1.15;
  const counts = document.querySelectorAll(".lb-count[data-count]");
  if (!counts.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  function digitColumn(digit, delay, stops) {
    const strip = document.createElement("span");
    strip.className = "lb-strip";
    strip.style.transitionDuration = `${ROLL_MS}ms`;
    strip.style.transitionDelay = `${delay}ms`;
    for (let turn = 0; turn <= SPINS; turn++) {
      for (let face = 0; face <= 9; face++) {
        const cell = document.createElement("span");
        cell.textContent = face;
        strip.append(cell);
      }
    }
    stops.push([strip, SPINS * 10 + Number(digit)]);
    const column = document.createElement("span");
    column.className = "lb-digit";
    column.setAttribute("aria-hidden", "true");
    column.append(strip);
    return column;
  }

  const stops = [];
  let order = 0;
  for (const count of counts) {
    const value = count.dataset.count;
    count.setAttribute("aria-label", value);
    count.replaceChildren(...[...value].map((digit) => digitColumn(digit, order++ * DIGIT_STAGGER_MS, stops)));
  }
  requestAnimationFrame(() => requestAnimationFrame(() => {
    for (const [strip, stop] of stops) strip.style.transform = `translateY(${-stop * DIGIT_HEIGHT_EM}em)`;
  }));
})();

(function () {
  const table = document.querySelector(".lb-table");
  const pager = document.querySelector(".lb-pager");
  if (!table || !pager) return;

  const rows = [...table.tBodies[0].rows];
  const pageSize = Number(table.dataset.pageSize) || 10;
  const pageCount = Math.ceil(rows.length / pageSize);
  if (pageCount < 2) return;
  const EDGE_PAGES = 1;
  const NEAR_PAGES = 1;

  const clamp = (page) => Math.min(Math.max(page, 1), pageCount);
  const pageFromUrl = () => clamp(Math.trunc(Number(new URLSearchParams(location.search).get("page"))) || 1);

  // 1 … 4 5 6 … 31: the first and last pages, and the pages around the current one.
  function visiblePages(current) {
    const pages = [];
    for (let page = 1; page <= pageCount; page++) {
      const nearEdge = page <= EDGE_PAGES || page > pageCount - EDGE_PAGES;
      const nearCurrent = Math.abs(page - current) <= NEAR_PAGES;
      if (nearEdge || nearCurrent) pages.push(page);
      else if (pages[pages.length - 1] !== null) pages.push(null);
    }
    return pages;
  }

  function button(label, page, { current = false, disabled = false, name } = {}) {
    const element = document.createElement("button");
    element.type = "button";
    element.textContent = label;
    element.dataset.page = page;
    element.disabled = disabled;
    if (current) element.setAttribute("aria-current", "page");
    if (name) element.setAttribute("aria-label", name);
    return element;
  }

  function render(current, { scroll = false } = {}) {
    const start = (current - 1) * pageSize;
    rows.forEach((row, index) => { row.hidden = index < start || index >= start + pageSize; });

    const range = document.createElement("span");
    range.className = "lb-range label";
    range.textContent = `${start + 1}–${Math.min(start + pageSize, rows.length)} of ${rows.length}`;

    const pages = document.createElement("div");
    pages.className = "lb-pages";
    pages.append(button("←", current - 1, { disabled: current === 1, name: "Previous page" }));
    for (const page of visiblePages(current)) {
      if (page === null) {
        const gap = document.createElement("span");
        gap.className = "lb-gap";
        gap.textContent = "…";
        pages.append(gap);
      } else {
        pages.append(button(String(page), page, { current: page === current, name: `Page ${page}` }));
      }
    }
    pages.append(button("→", current + 1, { disabled: current === pageCount, name: "Next page" }));

    pager.replaceChildren(range, pages);
    pager.hidden = false;
    if (scroll) table.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  pager.addEventListener("click", (event) => {
    const target = event.target.closest("button[data-page]");
    if (!target || target.disabled) return;
    const page = clamp(Number(target.dataset.page));
    const url = new URL(location.href);
    if (page === 1) url.searchParams.delete("page");
    else url.searchParams.set("page", page);
    history.pushState(null, "", url);
    render(page, { scroll: true });
  });
  addEventListener("popstate", () => render(pageFromUrl()));

  render(pageFromUrl());
})();
