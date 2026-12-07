document.addEventListener("sensor-run-selected", event => {
  const {row, runs} = event.detail;
  showRecallGrid(row, runs);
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

    const qualifyingTop = topRuns.filter(run => run.recall >= 0.8 && run.auc >= 0.95);
    const candidates = qualifyingTop.filter(run => run.impute !== "클래스");
    byId("smote-ranking-summary").textContent = topRuns.length
      ? "F1 상위 " + topRuns.length + "개 중 " + qualifyingTop.length + "개가 재현율·AUC 기준을 충족했다. "
        + "이 중 시험 정답을 쓰는 클래스 대체를 제외하면 현장 후보는 " + candidates.length + "개다. F1이 같으면 AUC가 높은 조건을 먼저 표시했다."
      : "";
    byId("smote-top-runs").hidden = !topRuns.length;
    byId("smote-results-status").textContent = topRuns.length ? "" : "이상치 기준 7개 실험 결과 없음";
    byId("smote-results-status").hidden = Boolean(topRuns.length);
    renderRecallCharts(runs);
  }

  function renderRecallCharts(runs) {
    const charts = byId("smote-recall-charts");
    charts.replaceChildren();
    const changes = [];
    const comparedRuns = runs.filter(run => run.impute === "평균");
    for (const model of ["랜덤포레스트", "KNN", "결정나무"]) {
      const figure = document.createElement("figure");
      const caption = document.createElement("figcaption");
      caption.textContent = model === "KNN" ? "KNN (k=3)" : model;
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


  function renderMatchedModelDetails(study) {
    const {train, test} = study.cohort;
    const ae = study.models.find(model => model.name === "오토인코더");
    const cnn = study.models.find(model => model.name === "CNN");
    const values = {
      train: train.n, test: test.n, testFail: test.fail, testGood: test.good,
      aeFit: study.ae.normal_fit, aeCalibration: study.ae.normal_calibration,
      aeInputs: study.ae.sensor_count, aeThreshold: study.ae.threshold.toFixed(4),
      aeTP: ae.tp, aeFP: ae.fp, cnnTP: cnn.tp, cnnFP: cnn.fp,
      cnnOofFail: study.cnn.oof_fail, cnnOofDetected: study.cnn.oof_detected
    };
    document.querySelectorAll("[data-shared]").forEach(node => {
      node.textContent = values[node.dataset.shared];
    });
  }

  renderMatchedModelDetails(window.INTEGRATED.meta.matchedComparison);

  function addTableRow(body, heading, values) {
    const row = body.insertRow();
    const th = document.createElement("th");
    th.scope = "row";
    th.textContent = heading;
    row.append(th);
    for (const value of values) row.insertCell().textContent = value;
  }

  function renderOutlierComparison(runs) {
    const cohortRows = byId("outlier-cohort-rows");
    const scoreRows = byId("outlier-score-rows");
    cohortRows.replaceChildren();
    scoreRows.replaceChildren();
    const cohorts = window.INTEGRATED.meta.cohorts;
    for (const limit of [7, 6, 5, 4]) {
      const cohort = cohorts.find(item => item["이상치 기준"] === limit);
      addTableRow(cohortRows, limit + "개 이상",
        [cohort["양품 제외"], cohort["불량 제외"], cohort["남은 행"]]);
    }
    const selected = runs.filter(run => run.model === "랜덤포레스트" && run.sampling === "계통" && run.smote === "적용");
    for (const method of ["평균", "선형회귀", "결정나무", "KNN"]) {
      const scores = [7, 4].map(limit => selected.find(run => run.limit === limit && run.impute === method));
      addTableRow(scoreRows, method, scores.map(run => run ? run.f1.toFixed(3) : "—"));
    }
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
      renderOutlierComparison(runs);
      lastRuns = runs;
    }
  });
})();
