(() => {
  "use strict";

  const count = new Intl.NumberFormat("ko-KR");
  const plot = { left: 51, right: 378, top: 14, bottom: 172 };
  const x = rate => plot.left + rate * (plot.right - plot.left);
  const y = rate => plot.bottom - rate * (plot.bottom - plot.top);
  const grid = [0, 0.25, 0.5, 0.75, 1].map(tick => `
    <path class="ad-grid" d="M ${x(tick)} ${plot.top} V ${plot.bottom} M ${plot.left} ${y(tick)} H ${plot.right}"/>
    <text x="${x(tick)}" y="${plot.bottom + 17}" text-anchor="middle">${tick * 100}</text>
    <text x="${plot.left - 7}" y="${y(tick) + 4}" text-anchor="end">${tick * 100}</text>
  `).join("");

  function matrixCell(value, code, label, tone) {
    return `<td class="ad-${tone}"><strong>${count.format(value)}</strong>
      <span>${label} · ${code}</span></td>`;
  }

  function renderMatrix(node, row) {
    node.innerHTML = `
      <h3 class="ad-heading">혼동행렬</h3>
      <table class="ad-matrix" aria-label="테스트 데이터 혼동행렬. 양성은 불량">
        <thead><tr><td></td><th scope="col">예측 양품</th><th scope="col">예측 불량</th></tr></thead>
        <tbody>
          <tr><th scope="row">실제 양품</th>${matrixCell(row.tn, "TN", "정상 통과", "correct")}${matrixCell(row.fp, "FP", "과검출", "error")}</tr>
          <tr><th scope="row">실제 불량</th>${matrixCell(row.fn, "FN", "미검출", "error")}${matrixCell(row.tp, "TP", "불량 검출", "correct")}</tr>
        </tbody>
      </table>
      <p class="ad-note">양성 기준은 불량입니다. 각 칸은 테스트 제품 수를 나타냅니다.</p>`;
  }

  const axes = `${grid}
    <text class="ad-axis" transform="translate(13,94) rotate(-90)" text-anchor="middle">불량 검출률 (%)</text>
    <text class="ad-axis" x="215" y="210" text-anchor="middle">양품 오검출률 (%)</text>
    <path class="ad-baseline" d="M ${plot.left} ${plot.bottom} L ${plot.right} ${plot.top}"/>`;

  function curvePath(coordinates) {
    return coordinates.map(([fpr, tpr], index) =>
      `${index === 0 ? "M" : "L"} ${x(fpr).toFixed(3)} ${y(tpr).toFixed(3)}`
    ).join(" ");
  }

  function renderRoc(node, row) {
    const auc = Number.isFinite(row.auc) ? row.auc.toFixed(4) : "—";
    node.innerHTML = `<div class="ad-chart-head"><h3 class="ad-heading">ROC 곡선</h3>
      <span class="ad-auc">AUC <strong>${auc}</strong></span></div>`;
    if (!row.roc || row.roc.length < 2) {
      node.insertAdjacentHTML("beforeend", '<p class="ad-note">이 실험의 ROC 좌표가 없습니다.</p>');
      return;
    }
    node.insertAdjacentHTML("beforeend", `
      <svg class="ad-roc" viewBox="0 0 400 216" role="img" aria-labelledby="ad-roc-title ad-roc-desc">
        <title id="ad-roc-title">선택한 실험의 ROC 곡선</title>
        <desc id="ad-roc-desc">판정 문턱에 따른 양품 오검출률과 불량 검출률. 곡선 아래 면적은 ${auc}입니다.</desc>
        ${axes}
        <path class="ad-curve" d="${curvePath(row.roc)}"/>
      </svg>
      <div class="ad-key"><span>선택한 모델</span><span>무작위 기준</span></div>`);
  }

  window.renderStudyDiagnostics = (matrix, roc, row) => {
    renderMatrix(matrix, row);
    renderRoc(roc, row);
    // 관리자 화면의 기존 실험 곡선과 접근성 레이블 ID를 구분한다.
    const chart = roc.querySelector("svg");
    if (chart) {
      chart.querySelector("title").id = "common-roc-title";
      chart.querySelector("desc").id = "common-roc-desc";
      chart.setAttribute("aria-labelledby", "common-roc-title common-roc-desc");
    }
  };

  const comparisonModels = [
    { key: "결정나무", label: "결정나무", style: "ad-tree" },
    { key: "랜덤포레스트", label: "랜덤포레스트", style: "ad-forest" },
    { key: "KNN", label: "KNN (k=3)", style: "ad-knn" },
    { key: "오토인코더", label: "오토인코더", style: "ad-ae" },
    { key: "CNN", label: "CNN", style: "ad-cnn" },
  ];

  function legendLine(style) {
    return `<svg aria-hidden="true" viewBox="0 0 32 10"><path class="${style}" d="M 1 5 H 31"/></svg>`;
  }

  window.renderAdminComparison = function renderAdminComparison(rows) {
    const node = document.getElementById("compare-roc");
    const curves = [];
    const legends = [];
    for (const { key, label, style } of comparisonModels) {
      const row = rows.find(item => item.model === key);
      if (!row) continue;
      const available = row.roc?.length >= 2;
      if (available) curves.push(`<path class="ad-curve ${style}" d="${curvePath(row.roc)}"/>`);
      const auc = Number.isFinite(row.auc) ? row.auc.toFixed(4) : "—";
      legends.push(`<li>${legendLine(style)}<span>${label}${available ? "" : " (곡선 미제공)"}</span><strong>${auc}</strong></li>`);
    }
    if (!legends.length) {
      node.replaceChildren();
      return;
    }
    node.innerHTML = `<div class="ad-comparison">
      <h3 class="ad-heading">모델별 ROC 곡선</h3>
      <p class="ad-compare-conditions"></p>
      <div class="ad-comparison-grid">
        <svg class="ad-roc" viewBox="0 0 400 216" role="img" aria-labelledby="ad-compare-title ad-compare-desc">
          <title id="ad-compare-title">같은 시험 제품에서 평가한 모델의 ROC 곡선</title>
          <desc id="ad-compare-desc">판정 문턱을 바꿔가며 구한 양품 오검출률과 불량 검출률입니다. 각 모델의 AUC는 범례에 표시됩니다.</desc>
          ${axes}
          ${curves.join("")}
        </svg>
        <div class="ad-comparison-legend">
          <div class="ad-legend-head"><span>모델</span><span>AUC</span></div>
          <ul aria-label="모델별 AUC">${legends.join("")}
            <li>${legendLine("ad-baseline")}<span>무작위 기준</span><strong>0.5000</strong></li></ul>
        </div>
      </div></div>`;
    const { limit, impute, sampling, smote } = rows[0];
    node.querySelector(".ad-compare-conditions").textContent = rows[0].additional
      ? `이상치 기준 ${limit} · ${sampling}추출 · 공통 시험 제품 ${rows[0].test}개 · 공정 센서와 합성 이미지`
      : `이상치 ${limit}개 이상 제거 · ${impute} 대체 · ${sampling} 추출 · SMOTE ${smote}`;
  };

  window.renderAdminDetail = function renderAdminDetail(row) {
    document.getElementById("detail-title").textContent = row.model === "KNN" ? "KNN (k=3)" : row.model;
    const conditions = document.getElementById("detail-conditions");
    const scores = document.getElementById("additional-scores");
    scores.hidden = !row.additional;
    if (row.additional) {
      const {cohort, ae} = window.INTEGRATED.meta.matchedComparison;
      const cutoff = row.threshold.toFixed(5);
      const method = row.model === "CNN"
        ? `합성 이미지 448×64 · 학습 제품의 3겹 교차검증으로 정한 불량 확률 기준 ${cutoff}`
        : `공정 센서 · 결정나무 결측 대체 · 양품 ${ae.normal_fit}개로 학습하고 별도 양품 ${ae.normal_calibration}개로 정한 복원 오차 기준 ${cutoff}`;
      conditions.textContent =
        `이상치 기준 ${row.limit} · 계통추출 · 학습 분할 ${cohort.train.n}개 · 공통 시험 ${row.test}개. ${method}.`;
      scores.replaceChildren();
      for (const [key, label] of Object.entries(metricNames)) {
        const group = document.createElement("div");
        const term = document.createElement("dt");
        const value = document.createElement("dd");
        term.textContent = label;
        value.textContent = row[key].toFixed(4);
        group.append(term, value);
        scores.append(group);
      }
    } else {
      const training = row.smote === "적용" ? "학습(SMOTE 적용 후)" : "학습";
      conditions.textContent =
        `이상치 ${row.limit}개 이상 제거 · ${row.impute} 대체 · ${row.sampling} 추출 · SMOTE ${row.smote} · ${training} ${count.format(row.train)}행 · 테스트 ${count.format(row.test)}행`;
    }
    renderMatrix(document.getElementById("detail-matrix"), row);
    renderRoc(document.getElementById("detail-roc"), row);
  };
})();
