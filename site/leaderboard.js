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
  const search = document.querySelector(".lb-search");
  const empty = document.querySelector(".lb-empty");
  if (!table || !pager) return;

  const rows = [...table.tBodies[0].rows];
  const pageSize = Number(table.dataset.pageSize) || 10;
  const EDGE_PAGES = 1;
  const NEAR_PAGES = 1;
  const params = () => new URLSearchParams(location.search);
  const normalize = (text) => text.trim().toLowerCase().replace(/^[@#]/, "");

  let shown = rows;
  const pageCount = () => Math.max(Math.ceil(shown.length / pageSize), 1);
  const clamp = (page) => Math.min(Math.max(page, 1), pageCount());
  const pageFromUrl = () => clamp(Math.trunc(Number(params().get("page"))) || 1);

  // A row matches on its username or any of its pull request numbers.
  function filter(query) {
    const needle = normalize(query);
    shown = needle ? rows.filter((row) => row.dataset.search.includes(needle)) : rows;
    for (const row of rows) row.hidden = true;
    if (empty) empty.hidden = shown.length > 0;
    table.dataset.matches = shown.length;
  }

  // 1 … 4 5 6 … 31: the first and last pages, and the pages around the current one.
  function visiblePages(current) {
    const pages = [];
    for (let page = 1; page <= pageCount(); page++) {
      const nearEdge = page <= EDGE_PAGES || page > pageCount() - EDGE_PAGES;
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
    shown.forEach((row, index) => { row.hidden = index < start || index >= start + pageSize; });
    pager.hidden = shown.length <= pageSize;
    if (pager.hidden) return;

    const range = document.createElement("span");
    range.className = "lb-range label";
    range.textContent = `${start + 1}–${Math.min(start + pageSize, shown.length)} of ${shown.length}`;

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
    pages.append(button("→", current + 1, { disabled: current === pageCount(), name: "Next page" }));
    pager.replaceChildren(range, pages);
    if (scroll) table.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  function setUrl(changes, push) {
    const url = new URL(location.href);
    for (const [key, value] of Object.entries(changes)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    history[push ? "pushState" : "replaceState"](null, "", url);
  }

  pager.addEventListener("click", (event) => {
    const target = event.target.closest("button[data-page]");
    if (!target || target.disabled) return;
    const page = clamp(Number(target.dataset.page));
    setUrl({ page: page === 1 ? "" : page }, true);
    render(page, { scroll: true });
  });

  if (search) {
    search.hidden = false;
    search.addEventListener("input", () => {
      filter(search.value);
      setUrl({ q: search.value.trim(), page: "" }, false);
      render(1);
    });
  }

  function fromUrl() {
    const query = params().get("q") ?? "";
    if (search) search.value = query;
    filter(query);
    render(pageFromUrl());
  }
  addEventListener("popstate", fromUrl);
  fromUrl();
})();
