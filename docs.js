// Docs pages: sidebar drawer, synced tabs, copy buttons, "On this page" tracking,
// search, the helpful widget and checklists. Animated figures live in scenes.js.
(function () {
  var body = document.body;
  var docsRoot = body.dataset.docsRoot || "./";
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };

  // ---- sidebar drawer (narrow screens) ---------------------------------------
  var menu = document.querySelector(".menu-toggle");
  var sidebar = document.getElementById("sidebar");
  var scrim = document.querySelector(".scrim");
  var narrow = matchMedia("(max-width: 920px)");
  function drawer(open) {
    sidebar.classList.toggle("open", open);
    sidebar.inert = narrow.matches && !open;
    scrim.hidden = !open;
    menu.setAttribute("aria-expanded", open ? "true" : "false");
    menu.setAttribute("aria-label", open ? "Close navigation" : "Open navigation");
    if (open) { var cur = sidebar.querySelector('[aria-current="page"]'); if (cur) cur.scrollIntoView({ block: "center" }); }
  }
  menu.addEventListener("click", function () { drawer(!sidebar.classList.contains("open")); });
  scrim.addEventListener("click", function () { drawer(false); });
  sidebar.addEventListener("click", function (e) { if (e.target.closest("a")) drawer(false); });
  window.addEventListener("pageshow", function () { drawer(false); });
  narrow.addEventListener("change", function () { drawer(false); });
  drawer(false);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && sidebar.classList.contains("open")) { drawer(false); menu.focus(); } });
  // Keep the current page in view in the desktop sidebar.
  var current = sidebar.querySelector('[aria-current="page"]');
  if (current && current.offsetTop > sidebar.clientHeight * 0.6) current.scrollIntoView({ block: "center" });

  // ---- tabs, synced by group and remembered ---------------------------------
  var sets = Array.prototype.slice.call(document.querySelectorAll(".doc-tabs"));
  function choose(set, label, focus) {
    var tabs = set.querySelectorAll(':scope > .os > [role="tab"]');
    var found = false;
    tabs.forEach(function (t) { if (t.dataset.tab === label) found = true; });
    if (!found) return false;
    tabs.forEach(function (t) {
      var on = t.dataset.tab === label;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      if (on && focus) t.focus();
    });
    return true;
  }
  function chooseGroup(group, label, origin) {
    sets.forEach(function (s) { if (s !== origin && s.dataset.group === group) choose(s, label, false); });
  }
  sets.forEach(function (set) {
    var group = set.dataset.group;
    var saved = group && store.get("optics-tab:" + group);
    if (saved) choose(set, saved, false);
    var tabs = Array.prototype.slice.call(set.querySelectorAll(':scope > .os > [role="tab"]'));
    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () {
        var y = t.getBoundingClientRect().top;
        choose(set, t.dataset.tab, false);
        if (group) { store.set("optics-tab:" + group, t.dataset.tab); chooseGroup(group, t.dataset.tab, set); }
        // Keep the clicked tab where it was when other sets above change height.
        window.scrollBy(0, t.getBoundingClientRect().top - y);
      });
      t.addEventListener("keydown", function (e) {
        var j = null, n = tabs.length;
        if (e.key === "ArrowRight") j = (i + 1) % n;
        else if (e.key === "ArrowLeft") j = (i - 1 + n) % n;
        if (j !== null) { e.preventDefault(); tabs[j].click(); tabs[j].focus(); }
      });
    });
  });

  // ---- copy buttons ------------------------------------------------------------
  function copied(btn, label) {
    var span = btn.querySelector("span") || btn;
    span.dataset.label = span.dataset.label || span.textContent;
    span.textContent = label || "Copied";
    btn.classList.add("done");
    clearTimeout(btn.copiedTimer);
    btn.copiedTimer = setTimeout(function () { span.textContent = span.dataset.label; btn.classList.remove("done"); }, 1600);
  }
  function writeClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text);
    var ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); } catch (e) {}
    ta.remove();
    return Promise.resolve();
  }
  // Diagrams: a light runs along each line in drawing order once when the diagram comes
  // into view, again on hover, focus or Replay; Expand opens it at full width.
  var still = matchMedia("(prefers-reduced-motion: reduce), (max-width: 640px)");
  var full;
  var ICON_REPLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5a7 7 0 1 1-6.6 4.7l1.9.6A5 5 0 1 0 12 7v3L7.5 6 12 2z"/></svg>';
  function lines(svg) {
    return Array.prototype.slice.call(svg.querySelectorAll("path.flowchart-link, path.transition, .messageLine0, .messageLine1"));
  }
  function addPulses(fig) {
    var svg = fig.querySelector(".diagram-canvas > svg");
    var edges = lines(svg);
    var step = Math.min(0.32, 3.2 / Math.max(edges.length, 1));
    edges.forEach(function (edge, i) {
      var len = edge.getTotalLength ? edge.getTotalLength() : Math.hypot(edge.x2.baseVal.value - edge.x1.baseVal.value, edge.y2.baseVal.value - edge.y1.baseVal.value);
      if (!len) return;
      var pulse = edge.cloneNode(false);
      pulse.removeAttribute("id");
      pulse.removeAttribute("marker-end");
      pulse.removeAttribute("marker-start");
      pulse.removeAttribute("style");
      pulse.setAttribute("class", "dg-pulse");
      pulse.style.setProperty("--len", len + "px");
      pulse.style.setProperty("--seg", Math.min(36, len * 0.6) + "px");
      pulse.style.setProperty("--run", Math.max(0.7, Math.min(1.4, len / 260)) + "s");
      pulse.style.setProperty("--at", (i * step).toFixed(2) + "s");
      edge.parentNode.insertBefore(pulse, edge.nextSibling);
    });
  }
  function play(fig) {
    if (still.matches) return;
    fig.classList.remove("dg-play");
    void fig.offsetWidth;
    fig.classList.add("dg-play");
  }
  function expand(fig) {
    if (!full) {
      full = document.createElement("dialog");
      full.className = "diagram-full";
      full.addEventListener("click", function (e) { if (e.target === full) full.close(); });
      document.body.appendChild(full);
    }
    var copy = fig.cloneNode(true);
    copy.classList.remove("dg-play");
    copy.querySelectorAll(".diagram-act").forEach(function (b) { b.remove(); });
    var close = document.createElement("button");
    close.type = "button";
    close.className = "diagram-act";
    close.textContent = "Close";
    close.addEventListener("click", function () { full.close(); });
    copy.querySelector("figcaption").appendChild(close);
    full.replaceChildren(copy);
    full.showModal();
    close.focus();
    var canvas = copy.querySelector(".diagram-canvas");
    canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2;
  }
  var seen = "IntersectionObserver" in window && new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { play(e.target); seen.unobserve(e.target); } });
  }, { threshold: 0.45 });
  document.querySelectorAll(".prose .diagram").forEach(function (fig) {
    var cap = fig.querySelector("figcaption");
    addPulses(fig);
    var replay = document.createElement("button");
    replay.type = "button";
    replay.className = "diagram-act diagram-replay";
    replay.setAttribute("aria-label", "Replay the flow");
    replay.innerHTML = ICON_REPLAY;
    replay.addEventListener("click", function () { play(fig); });
    var open = document.createElement("button");
    open.type = "button";
    open.className = "diagram-act";
    open.textContent = "Expand";
    open.addEventListener("click", function () { expand(fig); });
    cap.appendChild(replay);
    cap.appendChild(open);
    var canvas = fig.querySelector(".diagram-canvas");
    canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2;
    canvas.addEventListener("pointerenter", function (e) { if (e.pointerType !== "touch") play(fig); });
    canvas.addEventListener("focus", function () { play(fig); });
    if (seen) seen.observe(fig);
  });

  document.querySelectorAll(".doc-code .copy, .doc-prompt .copy").forEach(function (btn) {
    btn.addEventListener("click", function () { writeClipboard(btn.dataset.copy).then(function () { copied(btn); }); });
  });
  document.querySelectorAll(".doc-prompt").forEach(function (prompt) {
    var head = prompt.previousElementSibling;
    while (head && !/^H[23]$/.test(head.tagName)) head = head.previousElementSibling;
    if (!head || head.tagName !== "H3") return;
    var row = document.createElement("div");
    row.className = "idea-head";
    head.before(row);
    row.append(head, prompt);
  });
  var pageCopy = document.querySelector(".page-copy");
  if (pageCopy) pageCopy.addEventListener("click", function () {
    fetch(pageCopy.dataset.md).then(function (r) { return r.text(); }).then(writeClipboard).then(function () { copied(pageCopy, "Copied as Markdown"); });
  });

  // ---- on this page ------------------------------------------------------------
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll(".toc a"));
  if (tocLinks.length && "IntersectionObserver" in window) {
    var heads = tocLinks.map(function (a) { return document.getElementById(a.getAttribute("href").slice(1)); }).filter(Boolean);
    var visible = new Set();
    var mark = function () {
      var active = null;
      for (var i = 0; i < heads.length; i++) { if (heads[i].getBoundingClientRect().top < Math.max(160, innerHeight * .35)) active = heads[i]; }
      if (!active) active = heads[0];
      tocLinks.forEach(function (a) { a.classList.toggle("active", a.getAttribute("href") === "#" + active.id); });
    };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { if (e.isIntersecting) visible.add(e.target); else visible.delete(e.target); });
      mark();
    }, { rootMargin: "-100px 0px -55% 0px" });
    heads.forEach(function (h) { io.observe(h); });
    window.addEventListener("scroll", function () { requestAnimationFrame(mark); }, { passive: true });
    mark();
  }

  // ---- long tables -------------------------------------------------------------
  // Every row stays in the page, so search engines, agents and the Markdown twin keep the whole table.
  var LONG = 12, SHOWN = 8, FILTERED = 15;
  var longTables = [];
  document.querySelectorAll("body:not(.tables-full) .prose .table-wrap").forEach(function (wrap, n) {
    var rows = Array.prototype.slice.call(wrap.querySelectorAll("tbody > tr"));
    if (rows.length <= LONG) return;
    var box = document.createElement("div");
    box.className = "long-table clipped";
    wrap.parentNode.insertBefore(box, wrap);
    box.appendChild(wrap);
    wrap.id = wrap.id || "long-table-" + n;
    rows.forEach(function (r, i) { if (i >= SHOWN) r.classList.add("more"); });
    var bar = document.createElement("button");
    bar.type = "button";
    bar.className = "table-more";
    bar.setAttribute("aria-controls", wrap.id);
    box.appendChild(bar);
    var filter = null, live = null;
    function setOpen(open) {
      box.classList.toggle("clipped", !open);
      bar.setAttribute("aria-expanded", open ? "true" : "false");
      bar.textContent = open ? "Show fewer rows" : "Show all " + rows.length + " rows";
    }
    bar.addEventListener("click", function () {
      var open = box.classList.contains("clipped");
      setOpen(open);
      if (!open) box.scrollIntoView({ block: "nearest" });
    });
    if (rows.length > FILTERED) {
      filter = document.createElement("input");
      filter.type = "search";
      filter.className = "table-filter";
      filter.placeholder = "Filter " + rows.length + " rows";
      filter.setAttribute("aria-label", "Filter the rows of this table");
      filter.setAttribute("aria-controls", wrap.id);
      live = document.createElement("p");
      live.className = "table-none";
      live.setAttribute("aria-live", "polite");
      box.insertBefore(filter, wrap);
      wrap.after(live);
      filter.addEventListener("input", function () {
        var q = filter.value.trim().toLowerCase();
        var hits = 0;
        rows.forEach(function (r) {
          var on = !q || r.textContent.toLowerCase().indexOf(q) > -1;
          r.hidden = !on;
          if (on) hits++;
        });
        box.classList.toggle("filtering", !!q);
        live.textContent = !q ? "" : hits ? hits + " of " + rows.length + " rows match" : "No rows match “" + filter.value.trim() + "”.";
        live.classList.toggle("shown", !!q && !hits);
      });
    }
    setOpen(false);
    longTables.push({ box: box, open: function () { setOpen(true); } });
  });
  function openAllTables() { longTables.forEach(function (t) { t.open(); }); }
  function openTableAt(hash) {
    var id;
    try { id = decodeURIComponent(hash.slice(1)); } catch (e) { return; }
    var target = id && document.getElementById(id);
    var box = target && target.closest && target.closest(".long-table");
    if (box) longTables.forEach(function (t) { if (t.box === box) t.open(); });
  }
  if (longTables.length) {
    // The browser's own find cannot see rows that are not shown, so Cmd/Ctrl+F shows them first.
    document.addEventListener("keydown", function (e) { if (e.key.toLowerCase() === "f" && (e.metaKey || e.ctrlKey)) openAllTables(); });
    window.addEventListener("beforeprint", openAllTables);
    window.addEventListener("hashchange", function () { openTableAt(location.hash); });
    openTableAt(location.hash);
  }

  // ---- sortable tables ---------------------------------------------------------
  var RANKS = {
    priority: ["low", "low to medium", "medium", "medium to high", "high"],
    difficulty: ["beginner", "beginner to intermediate", "intermediate", "intermediate to advanced", "advanced"]
  };
  document.querySelectorAll(".prose .table-wrap table").forEach(function (table) {
    var body = table.tBodies[0];
    var rows = Array.prototype.slice.call(body.rows);
    var cols = [];
    Array.prototype.forEach.call(table.querySelectorAll("thead th"), function (th, i) {
      var order = RANKS[th.textContent.trim().toLowerCase()];
      if (!order) return;
      var ranks = rows.map(function (r) { return order.indexOf(r.cells[i].textContent.trim().toLowerCase()); });
      if (ranks.indexOf(-1) < 0) cols.push({ th: th, ranks: ranks });
    });
    if (!cols.length) return;
    var state = { col: cols[0], dir: 1 };
    function sort() {
      var keys = [state.col].concat(cols.filter(function (c) { return c !== state.col; }));
      var order = rows.map(function (_, i) { return i; }).sort(function (a, b) {
        for (var k = 0; k < keys.length; k++) {
          var d = keys[k].ranks[a] - keys[k].ranks[b];
          if (d) return k ? d : d * state.dir;
        }
        return a - b;
      });
      order.forEach(function (i) { body.appendChild(rows[i]); });
      cols.forEach(function (c) { c.th.setAttribute("aria-sort", c === state.col ? (state.dir > 0 ? "ascending" : "descending") : "none"); });
    }
    cols.forEach(function (c) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sort-btn";
      btn.textContent = c.th.textContent.trim();
      c.th.textContent = "";
      c.th.appendChild(btn);
      btn.addEventListener("click", function () {
        if (state.col === c) state.dir = -state.dir; else state = { col: c, dir: 1 };
        sort();
      });
    });
    sort();
  });

  // ---- was this helpful --------------------------------------------------------
  var helpful = document.querySelector(".helpful");
  if (helpful) helpful.querySelectorAll("[data-vote]").forEach(function (b) {
    b.addEventListener("click", function () {
      helpful.querySelector(".helpful-btns").hidden = true;
      var thanks = helpful.querySelector(".helpful-thanks");
      if (b.dataset.vote === "yes") thanks.textContent = "Thanks for telling us.";
      thanks.hidden = false;
    });
  });

  // ---- checklists remember their ticks ----------------------------------------
  document.querySelectorAll(".task input[type=checkbox]").forEach(function (box, i) {
    var key = "optics-check:" + location.pathname + ":" + (box.dataset.key || i);
    box.checked = store.get(key) === "1";
    box.addEventListener("change", function () { store.set(key, box.checked ? "1" : "0"); });
    box.closest(".task").querySelector(".task-body").addEventListener("click", function (e) {
      if (e.target.closest("a, button, summary, input") || String(getSelection())) return;
      box.click();
    });
  });

  // ---- search ------------------------------------------------------------------
  var dialog = document.querySelector(".search-dialog");
  var input = dialog.querySelector(".search-input");
  var list = dialog.querySelector(".search-results");
  var empty = dialog.querySelector(".search-empty");
  var index = null, loading = null, selected = 0;

  function load() {
    if (index) return Promise.resolve(index);
    if (!loading) loading = fetch(docsRoot + "search.json").then(function (r) { return r.json(); }).then(function (d) { index = d; return d; });
    return loading;
  }
  function openSearch() {
    if (dialog.open) return;
    dialog.showModal();
    input.select();
    load().then(run);
  }
  document.querySelector(".search-open").addEventListener("click", openSearch);
  var closeBtn = dialog.querySelector(".search-close");
  closeBtn.addEventListener("click", function () { dialog.close(); });
  if (matchMedia("(pointer: coarse)").matches) closeBtn.textContent = "Close";
  input.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); dialog.close(); } });
  dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
  document.addEventListener("keydown", function (e) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
    if ((e.key === "/" && !typing) || (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey))) { e.preventDefault(); openSearch(); }
  });

  var escHtml = function (s) { return s.replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
  function snippet(text, terms) {
    var lower = text.toLowerCase(), at = -1;
    for (var i = 0; i < terms.length && at < 0; i++) at = lower.indexOf(terms[i]);
    if (at < 0) return escHtml(text.slice(0, 140));
    var start = Math.max(0, at - 50);
    var raw = (start ? "…" : "") + text.slice(start, start + 160);
    var words = terms.filter(function (t) { return t.length > 1; }).map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); });
    if (!words.length) return escHtml(raw);
    return raw.split(new RegExp("(" + words.join("|") + ")", "i")).map(function (part, i) { return i % 2 ? "<mark>" + escHtml(part) + "</mark>" : escHtml(part); }).join("");
  }
  function run() {
    if (!index) return;
    var q = input.value.trim().toLowerCase().slice(0, 200);
    var terms = q.split(/\s+/).filter(Boolean).slice(0, 8);
    var results;
    if (!terms.length) {
      results = ["get-started/quickstart", "get-started/install", "create/", "reference/keywords/", "reference/cli", "help/troubleshooting"]
        .map(function (u) { return index.filter(function (p) { return p.u === u; })[0]; }).filter(Boolean)
        .map(function (p) { return { p: p, hash: "", text: escHtml(p.d) }; });
    } else {
      results = [];
      index.forEach(function (p) {
        var title = p.t.toLowerCase(), desc = p.d.toLowerCase(), text = p.x.toLowerCase();
        var score = 0, hash = "", all = true;
        terms.forEach(function (t) {
          var s = 0;
          if (title.indexOf(t) > -1) s += title.indexOf(t) === 0 ? 14 : 10;
          if (desc.indexOf(t) > -1) s += 4;
          p.h.forEach(function (h) { if (h[0].toLowerCase().indexOf(t) > -1) { s += 5; if (!hash) hash = h[1]; } });
          var n = text.split(t).length - 1;
          s += Math.min(n, 6) * 0.6;
          if (!s) all = false;
          score += s;
        });
        // A heading that contains the whole query is the best place to land.
        // Link the best heading for the whole query: exact, then starts with it, then contains it; the first wins a tie.
        var best = 0;
        p.h.forEach(function (h) { var l = h[0].toLowerCase(), at = l.indexOf(q); if (at > -1 && terms.length) { var rank = l === q ? 3 : at === 0 ? 2 : 1; score += rank === 3 ? 30 : 12; if (rank > best) { best = rank; hash = h[1]; } } });
        if (title.indexOf(q) > -1) score += 12;
        var nav = (p.n || "").toLowerCase();
        if (nav === q || title === q) { score += 45; hash = ""; }
        else if (nav && nav.indexOf(q) > -1) score += 10;
        if ((" " + title.replace(/[^\w ]/g, " ") + " ").indexOf(" " + q + " ") > -1) { score += 20; hash = ""; }
        if (p.s === "Help") score *= 0.75;
        if (text.indexOf(q) > -1 && terms.length > 1) score += 6;
        if (all && score) results.push({ p: p, score: score, hash: hash, text: snippet(p.x, terms) });
      });
      results.sort(function (a, b) { return b.score - a.score; });
      results = results.slice(0, 12);
    }
    selected = 0;
    list.innerHTML = results.map(function (r, i) {
      return '<li><a role="option" href="' + docsRoot + r.p.u + (r.hash ? "#" + r.hash : "") + '" aria-selected="' + (i === 0) + '"><span class="sr-title"><span class="sr-sec">' + escHtml(r.p.s) + "</span>" + escHtml(r.p.t) + '</span><span class="sr-text">' + r.text + "</span></a></li>";
    }).join("");
    empty.hidden = results.length > 0;
  }
  input.addEventListener("input", function () { load().then(run); });
  input.addEventListener("keydown", function (e) {
    var items = list.querySelectorAll("a");
    if (!items.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[selected].setAttribute("aria-selected", "false");
      selected = (selected + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[selected].setAttribute("aria-selected", "true");
      items[selected].scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      items[selected].click();
    }
  });
  list.addEventListener("click", function (e) { if (e.target.closest("a")) dialog.close(); });
})();
