document.addEventListener("sensor-run-selected", event => {
  const {row, runs} = event.detail;
  showRecallGrid(row, runs);
  const byId = id => document.getElementById(id);
  const scores = [
    ["accuracy", "정확도", "전체 시험 제품 중 판정을 맞힌 비율"],
    ["precision", "정밀도", "불량 경보를 받은 제품 중 실제 불량 비율"],
    ["recall", "재현율", "실제 불량 중 경보가 발생한 비율"],
    ["f1", "불량 F1", "불량 정밀도와 재현율의 조화평균"]
  ];
  byId("metric-condition").textContent = row.model + " · " + byId("detail-conditions").textContent;
  byId("leak-note").textContent = row.impute === "클래스" ? "클래스 대체는 시험 제품의 양불 정답을 사용했다." : "";
  byId("scorecards").replaceChildren(...scores.map(([key, name, meaning]) => {
    const item = document.createElement("div");
    const label = document.createElement("strong"), value = document.createElement("b"), note = document.createElement("span");
    label.textContent = name;
    value.textContent = row[key].toFixed(3);
    note.textContent = meaning;
    item.append(label, value, note);
    return item;
  }));
});

function showRecallGrid(selected, runs) {
  const grid = document.getElementById("recall-by-method");
  const settings = runs.filter(run => run.limit === selected.limit && run.impute === selected.impute);
  const caption = grid.querySelector("caption");
  caption.textContent = "이상치 " + selected.limit + "개 이상 제외 · " + selected.impute + " 대체 · 불량 재현율";
  const body = grid.querySelector("tbody");
  body.replaceChildren();
  for (const model of ["결정나무", "랜덤포레스트", "KNN"]) {
    const tr = body.insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = model;
    tr.append(th);
    for (const sampling of ["단순임의", "계통", "층화"]) {
      for (const smote of ["미적용", "적용"]) {
        const run = settings.find(r => r.model === model && r.sampling === sampling && r.smote === smote);
        const cell = tr.insertCell();
        cell.textContent = (run.recall * 100).toFixed(1) + "%";
        cell.title = "불량 " + (run.tp + run.fn) + "개 중 " + run.tp + "개 검출";
        if (run === selected) cell.className = "selected-recall";
      }
    }
  }
}

(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  function renderSmoteAnalysis(rows) {
    const runs = rows.filter(run => Number(run.limit) === 7);
    const topRuns = runs.filter(run => Number.isFinite(run.f1)).sort((a, b) => b.f1 - a.f1 || b.auc - a.auc).slice(0, 6);
    const combined = topRuns.filter(run => run.sampling === "계통"
      && run.smote === "적용" && run.model === "랜덤포레스트");
    const forestWithSmote = topRuns.filter(run => run.smote === "적용" && run.model === "랜덤포레스트");
    const methods = new Set(combined.map(run => run.impute));
    const topRows = byId("smote-top-rows");
    topRows.replaceChildren();
    topRuns.forEach((run, index) => {
      const row = topRows.insertRow();
      const rank = document.createElement("th");
      rank.scope = "row";
      rank.textContent = index + 1;
      row.append(rank);
      for (const value of [run.impute, run.sampling + "추출", run.smote, run.model, run.f1.toFixed(4), Number.isFinite(run.auc) ? run.auc.toFixed(4) : "—"]) {
        row.insertCell().textContent = value;
      }
    });

    const observations = [];
    if (topRuns.length) {
      observations.push(forestWithSmote.length === topRuns.length
        ? "F1 상위 " + topRuns.length + "개 조합 모두 SMOTE 적용 랜덤포레스트"
        : "F1 상위 " + topRuns.length + "개 중 " + forestWithSmote.length + "개가 SMOTE 적용 랜덤포레스트");
      observations.push("그중 " + combined.length + "개에서 계통추출 적용");
      if (methods.size > 1) {
        observations.push("계통추출과 SMOTE를 적용한 랜덤포레스트는 서로 다른 결측치 대체 방법 " + methods.size + "가지에서 상위권 기록");
      }
    }
    const qualifyingTop = topRuns.filter(run => run.recall >= 0.8 && run.auc >= 0.95);
    observations.push("상위 " + topRuns.length + "개 중 재현율·AUC 기준 충족 " + qualifyingTop.length + "개");
    byId("smote-ranking-summary").textContent = observations.join(" · ");
    byId("smote-top-runs").hidden = !topRuns.length;
    byId("smote-results-status").textContent = topRuns.length ? "" : "이상치 기준 7개 실험 결과 없음";
    byId("smote-results-status").hidden = Boolean(topRuns.length);
    renderRecallCharts(runs);
    renderMethodDecision(runs, rows);
  }

  function renderRecallCharts(runs) {
    const charts = byId("smote-recall-charts");
    charts.replaceChildren();
    const changes = [];
    const comparedRuns = runs.filter(run => run.impute === "평균");
    for (const model of ["랜덤포레스트", "KNN", "결정나무"]) {
      const figure = document.createElement("figure");
      const caption = document.createElement("figcaption");
      caption.textContent = model;
      const plot = document.createElement("div");
      plot.className = "smote-plot";
      const axis = document.createElement("div");
      axis.className = "smote-axis";
      axis.setAttribute("aria-hidden", "true");
      for (const tick of [0, 25, 50, 75, 100]) {
        const marker = document.createElement("span");
        marker.className = "smote-tick";
        marker.style.setProperty("--position", tick + "%");
        marker.textContent = tick + "%";
        axis.append(marker);
      }
      plot.append(axis);

      for (const sampling of ["계통", "층화"]) {
        const group = document.createElement("div");
        const pair = document.createElement("div");
        pair.className = "smote-pair";
        const recall = ["미적용", "적용"].map(smote =>
          comparedRuns.find(run => run.model === model && run.sampling === sampling && run.smote === smote)?.recall
        );
        const samplingLabel = document.createElement("span");
        samplingLabel.className = "smote-sampling";
        samplingLabel.textContent = sampling + "추출";
        ["미적용", "적용"].forEach((smote, index) => {
          const value = recall[index];
          const available = Number.isFinite(value);
          const bar = document.createElement("div");
          bar.className = "smote-bar " + (index === 0 ? "smote-off" : "smote-on");
          bar.style.setProperty("--position", available ? value * 100 + "%" : "0%");
          const label = document.createElement("span");
          label.className = "smote-value";
          label.textContent = available ? (value * 100).toFixed(1) + "%" : "자료 없음";
          bar.setAttribute("role", "img");
          bar.setAttribute("aria-label", samplingLabel.textContent + ", SMOTE " + smote + ", 재현율 " + label.textContent);
          bar.append(label);
          pair.append(bar);
        });
        const deltaLabel = document.createElement("span");
        deltaLabel.className = "smote-delta";
        if (recall.every(Number.isFinite)) {
          const difference = Math.round((recall[1] - recall[0]) * 1000) / 10;
          changes.push(difference);
          deltaLabel.textContent = (difference > 0 ? "+" : "") + difference.toFixed(1) + "%p";
          deltaLabel.setAttribute("aria-label", "SMOTE 적용 후 재현율 변화 " + deltaLabel.textContent);
        } else {
          deltaLabel.textContent = "비교 자료 없음";
        }
        group.append(pair, samplingLabel, deltaLabel);
        plot.append(group);
      }
      figure.append(caption, plot);
      charts.append(figure);
    }
    charts.hidden = false;
    byId("smote-legend").hidden = false;
    const summary = byId("smote-recall-summary");
    const improved = changes.filter(change => change > 0).length;
    const declined = changes.filter(change => change < 0).length;
    const largestIncrease = improved ? " (최대 +" + Math.max(...changes).toFixed(1) + "%p)" : "";
    const outcome = improved === changes.length
      ? "대표 검증 조건 " + changes.length + "개 모두에서 SMOTE 적용 후 불량 재현율 상승"
      : "SMOTE 적용 후 불량 재현율 상승 " + improved + "개, 하락 " + declined
        + "개, 동일 " + (changes.length - improved - declined) + "개";
    byId("smote-recall-summary-text").textContent = outcome + largestIncrease;
    summary.hidden = !changes.length;
  }


  function renderMethodDecision(seven, all) {
    const best = seven.filter(run => run.impute !== "클래스" && run.recall >= .8 && run.auc >= .95)
      .sort((a,b) => b.f1 - a.f1 || b.auc - a.auc)[0];
    const selected = byId("selected-method-run");
    selected.textContent = best
      ? "기준 7 · 재현율과 AUC를 충족한 현장 후보의 F1 최고 조합 · " + best.impute + " 대체 · " + best.sampling + "추출 · SMOTE " + best.smote + " · " + best.model
        + " (불량 " + best.tp + "/" + (best.tp + best.fn) + " 검출, 양품 " + best.fp + "/" + (best.fp + best.tn)
        + " 오경보, F1 " + best.f1.toFixed(3) + ", AUC " + best.auc.toFixed(3) + ")"
      : "기준 7에서 재현율·AUC 조건을 모두 만족한 조합이 없다.";
    const cutoff = byId("cutoff-f1").tBodies[0], reference = byId("method-reference-four").tBodies[0];
    cutoff.replaceChildren(); reference.replaceChildren();
    const increased = [], decreased = [], unchanged = [];
    for (const impute of ["평균","선형회귀","결정나무","KNN"]) {
      const runs = all.filter(r => r.impute === impute && r.model === "랜덤포레스트" && r.sampling === "계통" && r.smote === "적용");
      const before = runs.find(r => r.limit === 7), after = runs.find(r => r.limit === 4);
      if (!before || !after) continue;
      const addRow = (body, values) => {
        const row = body.insertRow(), head = document.createElement("th");
        head.scope = "row"; head.textContent = impute; row.append(head);
        for (const value of values) row.insertCell().textContent = value;
      };
      addRow(cutoff, [before.f1.toFixed(3), after.f1.toFixed(3)]);
      addRow(reference, [after.tp + " / " + (after.tp + after.fn), after.fp + " / " + (after.fp + after.tn),
        (100 * after.recall).toFixed(1) + "%", after.f1.toFixed(3)]);
      if (after.f1 > before.f1) increased.push(impute);
      else if (after.f1 < before.f1) decreased.push(impute);
      else unchanged.push(impute);
    }
    const findings = [[increased,"상승"],[decreased,"하락"],[unchanged,"동일"]]
      .filter(([names]) => names.length).map(([names,label]) => names.join("·") + "은 " + label);
    byId("cutoff-observed").textContent = "검증 결과 · 7개에서 4개로 강화했을 때의 불량 F1 — " + findings.join(", ") + ". 시험 제품도 달라진다.";
  }

  function fitSensorTable() {
    const wrapper = byId("sensor-table-scroll");
    const tenth = byId("rows").rows[9];
    if (!tenth) {
      wrapper.style.maxHeight = "";
      return;
    }
    const contentHeight = tenth.getBoundingClientRect().bottom - wrapper.querySelector("table").getBoundingClientRect().top;
    const borderAndScrollbar = wrapper.offsetHeight - wrapper.clientHeight;
    wrapper.style.maxHeight = Math.ceil(contentHeight + borderAndScrollbar) + "px";
  }
  window.addEventListener("resize", fitSensorTable);
  document.fonts.ready.then(fitSensorTable);
  let lastRuns;
  document.addEventListener("sensor-run-selected", event => {
    fitSensorTable();
    const runs = event.detail.runs;
    if (runs !== lastRuns) {
      renderSmoteAnalysis(runs);
      lastRuns = runs;
    }
  });
})();
