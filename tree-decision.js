(() => {
  "use strict";

  const root = document.getElementById("tree-decision");
  if (!root) return;
  const runs = window.STUDY.runs.filter(run => run.imputer === "tree");
  const samplingNames = {random: "단순임의추출", systematic: "계통추출", stratified: "층화추출"};
  const modelNames = {tree: "결정나무", forest: "랜덤포레스트", knn: "KNN"};
  const metricNames = {f1: "불량 F1", recall: "불량 재현율", precision: "불량 정밀도", accuracy: "정확도", auc: "ROC-AUC"};
  const storageKey = "process-signal.study.tree-decision.v1";
  const format = value => value.toFixed(4);
  const runKey = run => [run.imputer, run.sampling, Number(run.smote), run.model].join("/");
  const name = run => [samplingNames[run.sampling], run.smote ? "SMOTE 적용" : "SMOTE 미적용", modelNames[run.model]].join(" · ");
  const options = entries => Object.entries(entries).map(([key, label]) => `<option value="${key}">${label}</option>`).join("");
  const find = selector => root.querySelector(selector);

  function bestRuns(metric) {
    const high = Math.max(...runs.map(run => run[metric]));
    return runs.filter(run => Math.abs(run[metric] - high) < 1e-12);
  }

  let criterion = "f1";
  let saved;
  try {
    const stored = localStorage.getItem(storageKey);
    saved = runs.find(run => runKey(run) === stored);
  } catch {
    // The selection still works for this page when browser storage is unavailable.
  }
  let current = saved || bestRuns(criterion)[0];

  root.innerHTML = `
    <div class="td-rank">
      <label><span>최고 조합을 고를 지표</span><select id="td-criterion">${options(metricNames)}</select></label>
      <div><p class="td-rank-summary"></p><div class="td-winners" role="group" aria-label="최고 점수 조합 보기"></div></div>
    </div>
    <div class="td-workbench">
      <div class="td-inspect">
        <div class="td-fields" role="group" aria-label="상세 결과를 볼 조합">
          <label><span>추출 방식</span><select id="td-sampling">${options(samplingNames)}</select></label>
          <label><span>SMOTE</span><select id="td-smote">${options({0: "미적용", 1: "적용"})}</select></label>
          <label><span>분류 모델</span><select id="td-model">${options(modelNames)}</select></label>
        </div>
        <div class="td-score-strip"></div>
        <div class="td-figures">
          <div>
            <table class="td-matrix"><caption>혼동행렬 <small></small></caption>
              <thead><tr><td></td><th scope="col">예측 양품</th><th scope="col">예측 불량</th></tr></thead>
              <tbody>
                <tr><th scope="row">실제 양품</th><td data-count="tn"></td><td data-count="fp"></td></tr>
                <tr><th scope="row">실제 불량</th><td data-count="fn"></td><td data-count="tp"></td></tr>
              </tbody>
            </table>
          </div>
          <figure class="td-roc">
            <figcaption>ROC 곡선 <b class="td-auc"></b></figcaption>
            <svg viewBox="0 0 285 164" role="img" aria-labelledby="td-roc-title td-roc-desc">
              <title id="td-roc-title"></title><desc id="td-roc-desc"></desc>
              <path class="roc-gridline" d="M43 14H268M43 66H268M43 118H268M43 14V118M155.5 14V118M268 14V118"/>
              <path class="roc-area"></path>
              <path class="roc-baseline" d="M43 118L268 14"/><path class="roc-line"></path><circle class="roc-point" r="3.7"></circle>
              <g class="td-axis"><text x="38" y="18" text-anchor="end">1</text><text x="38" y="70" text-anchor="end">0.5</text><text x="38" y="121" text-anchor="end">0</text>
              <text x="43" y="134" text-anchor="middle">0</text><text x="155.5" y="134" text-anchor="middle">0.5</text><text x="268" y="134" text-anchor="middle">1</text>
              <text x="155" y="154" text-anchor="middle">양품 오경보율</text><text transform="translate(13 67) rotate(-90)" text-anchor="middle">불량 검출률</text></g>
            </svg>
            <div class="td-chart-legend"><span class="roc-key-base">무작위</span><span class="roc-key-point">기본 판정</span></div>
          </figure>
        </div>
      </div>
      <aside class="td-explain">
        <h3>이 조합의 성능 해석</h3>
        <p class="td-reason"></p>
        <button type="button" id="td-confirm">이 조합을 최종 선택</button>
        <p class="td-saved" role="status"></p>
        <button type="button" id="td-recall" hidden>최종 선택 조합 보기</button>
      </aside>
    </div>`;

  function renderRanking() {
    const winners = bestRuns(criterion);
    find(".td-rank-summary").textContent = `${metricNames[criterion]} ${format(winners[0][criterion])}${winners.length > 1 ? " · 공동 1위 " + winners.length + "개" : " · 1위"}`;
    find(".td-winners").innerHTML = winners.map(run =>
      `<button type="button" data-winner="${runKey(run)}">${name(run)}</button>`).join("");
  }

  function renderSaved() {
    const same = current === saved;
    find("#td-confirm").disabled = same;
    find("#td-confirm").textContent = same ? "최종 선택한 조합" : "이 조합을 최종 선택";
    find(".td-saved").textContent = saved ? "최종 선택 · " + name(saved) : "";
    find("#td-recall").hidden = !saved || same;
  }

  function render() {
    find("#td-sampling").value = current.sampling;
    find("#td-smote").value = String(Number(current.smote));
    find("#td-model").value = current.model;
    root.querySelectorAll("[data-winner]").forEach(button =>
      button.setAttribute("aria-pressed", String(button.dataset.winner === runKey(current))));
    for (const count of ["tn", "fp", "fn", "tp"]) {
      find(`[data-count="${count}"]`).textContent = current[count];
    }
    const {tn, fp, fn, tp} = current;
    find(".td-matrix small").textContent = "시험 " + (tn + fp + fn + tp) + "건";
    find(".td-score-strip").innerHTML = ["accuracy", "precision", "recall", "f1"].map(metric =>
      `<div><span>${metricNames[metric]}</span><strong>${format(current[metric])}</strong></div>`).join("");
    const pairs = window.ROC_CURVES[runKey(current)];
    const x = fpr => (43 + 225 * fpr).toFixed(3);
    const y = tpr => (118 - 104 * tpr).toFixed(3);
    const path = pairs.map(([fpr, tpr], i) => `${i ? "L" : "M"}${x(fpr)} ${y(tpr)}`).join(" ");
    find(".roc-line").setAttribute("d", path);
    find(".roc-area").setAttribute("d", path + " L268 118Z");
    find(".roc-point").setAttribute("cx", x(fp / (tn + fp)));
    find(".roc-point").setAttribute("cy", y(tp / (tp + fn)));
    find(".td-auc").textContent = "AUC " + format(current.auc);
    find("#td-roc-title").textContent = name(current) + "의 ROC 곡선";
    find("#td-roc-desc").textContent = `가로축은 양품 오경보율, 세로축은 불량 검출률이다. AUC는 ${format(current.auc)}이며 점은 기본 판정 기준을 표시한다.`;
    find(".td-reason").textContent = window.explainTreeRun(current, runs);
    renderSaved();
  }

  find("#td-criterion").addEventListener("change", event => {
    criterion = event.target.value;
    const winners = bestRuns(criterion);
    if (!winners.includes(current)) current = winners[0];
    renderRanking();
    render();
  });
  find(".td-winners").addEventListener("click", event => {
    const selected = event.target.closest("[data-winner]");
    if (!selected) return;
    current = runs.find(run => runKey(run) === selected.dataset.winner);
    render();
  });
  find(".td-fields").addEventListener("change", () => {
    current = runs.find(run => run.sampling === find("#td-sampling").value &&
      run.smote === Boolean(Number(find("#td-smote").value)) && run.model === find("#td-model").value);
    render();
  });
  find("#td-confirm").addEventListener("click", () => {
    saved = current;
    try {
      localStorage.setItem(storageKey, runKey(saved));
    } catch {
      // Keep the in-memory selection available when the device disallows saving.
    }
    renderSaved();
  });
  find("#td-recall").addEventListener("click", () => {
    if (saved) { current = saved; render(); }
  });
  window.addEventListener("select-tree-decision", event => {
    const candidate = event.detail;
    if (!candidate || candidate.imputer !== "tree") return;
    const run = runs.find(item => runKey(item) === runKey(candidate));
    if (run) { current = run; render(); }
  });
  renderRanking();
  render();
})();
