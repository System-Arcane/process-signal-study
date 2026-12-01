(() => {
  "use strict";

  const fields = {
    imputer: ["결측치 처리", {mean:"대표값(평균)", median:"중앙값", linear:"선형회귀", tree:"결정나무", knn:"KNN"}],
    sampling: ["추출 방식", {random:"단순임의", systematic:"계통", stratified:"층화"}],
    smote: ["SMOTE", {"0":"미적용", "1":"적용"}],
    model: ["분류 모델", {tree:"결정나무", forest:"랜덤포레스트", knn:"KNN"}]
  };
  const keyOf = row => [row.imputer,row.sampling,Number(row.smote),row.model].join("/");
  const pct = n => (100 * n).toFixed(1) + "%";

  // The axes and data use the same viewBox coordinates at all screen sizes.
  const left = 48, right = 410, top = 16, bottom = 256;
  const x = rate => left + (right - left) * rate;
  const y = rate => bottom - (bottom - top) * rate;
  const ticks = [0, .25, .5, .75, 1];
  const grid = ticks.map(t => `
    <path class="roc-gridline" d="M ${x(t)} ${top} V ${bottom} M ${left} ${y(t)} H ${right}"/>
    <text class="roc-tick" x="${x(t)}" y="${bottom+19}" text-anchor="middle">${100*t}</text>
    <text class="roc-tick" x="${left-8}" y="${y(t)+4}" text-anchor="end">${100*t}</text>`).join("");

  function setup(root) {
    const controls = Object.entries(fields).map(([field,[label,options]]) => `
      <label><span>${label}</span><select data-field="${field}">
      ${Object.entries(options).map(([value,text]) => `<option value="${value}">${text}</option>`).join("")}
      </select></label>`).join("");
    root.innerHTML = `
      <div class="roc-controls" role="group" aria-label="ROC 실험 선택">${controls}</div>
      <div class="roc-layout">
        <figure class="roc-figure">
          <div class="roc-plot-label">불량 검출률 TPR (%)</div>
          <svg viewBox="0 0 430 284" role="img" aria-labelledby="roc-graph-title roc-graph-desc">
            <title id="roc-graph-title"></title><desc id="roc-graph-desc"></desc>
            ${grid}
            <path class="roc-area"></path>
            <path class="roc-baseline" d="M ${left} ${bottom} L ${right} ${top}"></path>
            <path class="roc-line"></path><circle class="roc-point" r="4.4"></circle>
          </svg>
          <div class="roc-x-label">양품 오검출률 FPR (%)</div>
          <figcaption><span class="roc-key-curve">선택 모델</span><span class="roc-key-base">무작위 기준</span><span class="roc-key-point">기본 판정 기준</span></figcaption>
        </figure>
        <div class="roc-reading" aria-live="polite" aria-atomic="true">
          <h3>ROC-AUC</h3><strong class="roc-auc"></strong>
          <p>불량 판정 문턱을 바꾸면서 그린 곡선의 아래 면적이다. 1에 가까울수록 불량에 더 높은 점수를 부여한다.</p>
          <h4>기본 판정 기준에서</h4>
          <dl><div><dt>불량 검출률</dt><dd class="roc-tpr"></dd></div><div><dt>양품 오검출률</dt><dd class="roc-fpr"></dd></div></dl>
        </div>
      </div>`;
    root.querySelector(".roc-controls").addEventListener("change", () => {
      const select = key => root.querySelector(`[data-field="${key}"]`).value;
      const key = [select("imputer"),select("sampling"),select("smote"),select("model")].join("/");
      const run = window.STUDY.runs.find(row => keyOf(row) === key);
      if (run) window.dispatchEvent(new CustomEvent("select-run", {detail:run}));
    });
  }

  window.mountRocChart = function mountRocChart(root, run) {
    if (!root || !run) return;
    const pairs = window.ROC_CURVES?.[keyOf(run)];
    if (!pairs?.length) {
      root.textContent = "이 실험의 ROC 데이터를 불러올 수 없습니다.";
      return;
    }
    if (!root.querySelector(".roc-controls")) setup(root);
    for (const field of Object.keys(fields)) {
      root.querySelector(`[data-field="${field}"]`).value = field === "smote" ? Number(run.smote) : run[field];
    }
    const path = pairs.map(([fpr,tpr],index) =>
      (index ? "L " : "M ") + x(fpr).toFixed(3) + " " + y(tpr).toFixed(3)).join(" ");
    root.querySelector(".roc-line").setAttribute("d",path);
    root.querySelector(".roc-area").setAttribute("d",path + ` L ${right} ${bottom} Z`);
    const fpr = run.fp / (run.tn + run.fp);
    const tpr = run.tp / (run.tp + run.fn);
    const point = root.querySelector(".roc-point");
    point.setAttribute("cx",x(fpr));
    point.setAttribute("cy",y(tpr));
    const aucText = run.auc.toFixed(3);
    root.querySelector(".roc-auc").textContent = aucText;
    root.querySelector(".roc-tpr").textContent = `${run.tp}/${run.tp+run.fn} · ${pct(tpr)}`;
    root.querySelector(".roc-fpr").textContent = `${run.fp}/${run.tn+run.fp} · ${pct(fpr)}`;
    root.querySelector("title").textContent = fields.model[1][run.model] + "의 ROC 곡선";
    root.querySelector("desc").textContent =
      `가로축은 실제 양품을 불량이라고 판정한 비율, 세로축은 실제 불량을 검출한 비율이다. 무작위 기준선의 AUC는 0.5, 선택한 실험의 AUC는 ${aucText}이다. 기본 판정 기준에서 불량 검출률은 ${pct(tpr)}, 양품 오검출률은 ${pct(fpr)}이다.`;
  };
})();
