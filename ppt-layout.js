/* Fixed-size projection of the existing HTML slides. The scrolling page keeps its own navigation. */
(() => {
  const root = document.documentElement;
  if (root.dataset.format !== "ppt") return;

  const width = 1600, height = 900;
  const slides = Array.from(document.querySelectorAll("main section[data-title]"));
  const resultSlides = new Set(["common-models", "imputation-smote", "performance", "metrics", "roc", "limits"]);
  let active;
  let assetsReady = false;
  const frames = slides.map(slide => {
    const frame = document.createElement("div");
    frame.className = "ppt-frame";
    slide.before(frame);
    frame.append(slide);
    return frame;
  });

  function addScene(id, progress, caption) {
    const figure = document.createElement("figure");
    figure.className = "ppt-process-figure";
    const canvas = document.createElement("canvas");
    canvas.width = 960;
    canvas.height = 630;
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", caption);
    const label = document.createElement("figcaption");
    label.textContent = caption;
    figure.append(canvas, label);
    document.getElementById(id).append(figure);
    window.dispatchEvent(new CustomEvent("ppt-render-scene", {detail:{output:canvas, progress}}));
  }
  addScene("intro", 0, "사출기 단면 · 호퍼에 수지 펠릿 투입");
  addScene("process", .67, "사출기 단면 · 스크루가 전진하며 노즐에서 수지를 사출");
  document.querySelectorAll("#cleaning details, #overview details").forEach(panel => { panel.open = true; });
  const oneInput = document.querySelector('.knn-case[data-input="one"]');
  const oneLine = document.createElement("p");
  oneLine.className = "ppt-knn-one";
  oneLine.textContent = "입력 1개 사례 · 평균 배압 미기록, 금형 온도 3 " +
    oneInput.querySelector(".knn-readings div:last-child dd").textContent + " → 가소화 시간 " +
    oneInput.querySelector(".knn-prediction").textContent;
  oneInput.after(oneLine);

  // The projection shows all three splits and both SMOTE states side by side.
  const samples = window.INTEGRATED.meta.samples;
  function addDistribution(id, title, columns, rows, colors) {
    const figure = document.createElement("figure");
    figure.className = "ppt-distribution";
    const caption = document.createElement("figcaption");
    caption.textContent = title;
    figure.append(caption);
    const max = Math.max(...rows.map(([, a, b]) => a + b));
    for (const [label, a, b] of rows) {
      const row = document.createElement("div");
      const name = document.createElement("strong");
      name.textContent = label;
      const text = document.createElement("p");
      text.textContent = columns[0] + " " + a + "개 · " + columns[1] + " " + b + "개";
      const bar = document.createElement("div");
      bar.className = "ppt-distribution-bar";
      bar.setAttribute("aria-hidden", "true");
      for (const [i, value] of [a, b].entries()) {
        const segment = document.createElement("i");
        segment.style.width = (100 * value / max) + "%";
        segment.style.backgroundColor = colors[i];
        bar.append(segment);
      }
      row.append(name, text, bar);
      figure.append(row);
    }
    document.getElementById(id).append(figure);
  }
  addDistribution("sampling", "불량 121개가 배정된 곳", ["학습", "시험"],
    [["단순임의", samples.random.fail, samples.random.testFail],
     ["계통", samples.systematic.fail, samples.systematic.testFail],
     ["층화", samples.stratified.fail, samples.stratified.testFail]], ["#40726c", "#c68a46"]);
  addDistribution("smote", "계통추출 학습 표본의 양불 구성", ["양품", "불량"],
    [["적용 전", samples.systematic.good, samples.systematic.fail],
     ["적용 후", samples.systematic.good, samples.systematic.good]], ["#40726c", "#c65c35"]);
  document.querySelector("#factory .lead").textContent = "두 번째 제품에 불량 경보가 떴다. 작업자는 이 제품의 외관검사를 먼저 진행할 수 있다.";

  const picker = document.querySelector("#common-models .sensor-picker");
  const tableNote = document.createElement("p");
  tableNote.className = "ppt-table-note";
  const tableLink = document.createElement("a");
  const adminHref = document.querySelector(".admin-entry").getAttribute("href");
  const completeTable = new URL(adminHref, location.href);
  if (adminHref.startsWith("#")) completeTable.searchParams.delete("format");
  tableLink.href = completeTable.href;
  tableLink.dataset.pptLink = "";
  tableLink.textContent = "전체 실험표 열기 ↗";
  picker.before(tableNote);
  tableNote.append("기준 7의 90개 조건 중 불량 F1 상위 10개　", tableLink);
  document.querySelector("#factory .factory-heading a").dataset.pptLink = "";

  function fit(slide) {
    const frame = slide.parentElement;
    const scale = Math.min(1, height / slide.offsetHeight, width / slide.offsetWidth);
    frame.style.setProperty("--slide-fit", scale);
    const bg = getComputedStyle(slide).backgroundColor;
    frame.style.backgroundColor = bg === "rgba(0, 0, 0, 0)" ? "var(--surface)" : bg;
  }
  function viewport() {
    root.style.setProperty("--projection-scale", Math.min(innerWidth / width, innerHeight / height));
    slides.forEach(fit);
  }
  function activate() {
    const anchor = document.getElementById(location.hash.slice(1));
    active = anchor?.closest("section[data-title]") || slides[0];
    frames.forEach((frame, i) => {
      const current = slides[i] === active;
      frame.toggleAttribute("data-ppt-active", current);
      frame.inert = !current;
    });
    fit(active);
    if (assetsReady && (!resultSlides.has(active.id) || document.getElementById("rows").rows.length)) {
      root.dataset.pptReady = active.id;
    } else {
      delete root.dataset.pptReady;
    }
  }
  function jump(index) {
    if (slides[index]) location.hash = slides[index].id;
  }
  window.addEventListener("hashchange", activate);
  window.addEventListener("popstate", activate);
  window.addEventListener("resize", viewport);
  const sizes = new ResizeObserver(entries => entries.forEach(entry => fit(entry.target)));
  slides.forEach(slide => sizes.observe(slide));
  window.addEventListener("beforeprint", () => slides.forEach(fit));
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href^='#']");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const dest = document.getElementById(link.hash.slice(1))?.closest("section[data-title]");
    if (!dest) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    location.hash = dest.id;
  }, true);
  window.addEventListener("keydown", event => {
    if (event.key === "Escape" && !document.querySelector("dialog[open], [popover]:popover-open")) {
      const web = new URL(location.href);
      web.searchParams.delete("format");
      web.hash = active.id;
      location.assign(web.href);
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        event.target.closest("input,select,textarea,[contenteditable=true],dialog,[popover]:popover-open")) return;
    const idx = slides.indexOf(active);
    const to = {ArrowRight:idx+1, PageDown:idx+1, ArrowLeft:idx-1, PageUp:idx-1, Home:0, End:slides.length-1};
    if (Object.hasOwn(to,event.key)) {
      event.preventDefault();
      event.stopImmediatePropagation();
      jump(to[event.key]);
    }
  }, true);
  let touchX = null;
  window.addEventListener("touchstart", event => {
    touchX = event.touches.length === 1 ? event.touches[0].clientX : null;
  }, {passive:true});
  window.addEventListener("touchend", event => {
    if (touchX !== null) {
      const delta = event.changedTouches[0].clientX - touchX;
      if (Math.abs(delta) > 75) jump(slides.indexOf(active) + (delta < 0 ? 1 : -1));
    }
    touchX = null;
  }, {passive:true});
  function ready() {
    document.fonts.ready.then(() => requestAnimationFrame(() => {
      viewport();
      assetsReady = true;
      activate();
    }));
  }
  document.addEventListener("sensor-run-selected", () => requestAnimationFrame(() => {
    viewport();
    activate();
  }));
  viewport();
  activate();
  if (document.readyState === "complete") ready();
  else window.addEventListener("load", ready, {once:true});
})();
