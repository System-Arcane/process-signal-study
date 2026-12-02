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

  function renderRoc(node, row) {
    const auc = Number.isFinite(row.auc) ? row.auc.toFixed(4) : "—";
    node.innerHTML = `<div class="ad-chart-head"><h3 class="ad-heading">ROC 곡선</h3>
      <span class="ad-auc">AUC <strong>${auc}</strong></span></div>`;
    if (!row.roc || row.roc.length < 2) {
      node.insertAdjacentHTML("beforeend", '<p class="ad-note">이 실험의 ROC 좌표가 없습니다.</p>');
      return;
    }
    const curve = row.roc.map(([fpr, tpr], index) =>
      `${index === 0 ? "M" : "L"} ${x(fpr).toFixed(3)} ${y(tpr).toFixed(3)}`
    ).join(" ");
    node.insertAdjacentHTML("beforeend", `
      <svg class="ad-roc" viewBox="0 0 400 216" role="img" aria-labelledby="ad-roc-title ad-roc-desc">
        <title id="ad-roc-title">선택한 실험의 ROC 곡선</title>
        <desc id="ad-roc-desc">판정 문턱에 따른 양품 오검출률과 불량 검출률. 곡선 아래 면적은 ${auc}입니다.</desc>
        ${grid}
        <text class="ad-axis" transform="translate(13,94) rotate(-90)" text-anchor="middle">불량 검출률 (%)</text>
        <text class="ad-axis" x="215" y="210" text-anchor="middle">양품 오검출률 (%)</text>
        <path class="ad-baseline" d="M ${plot.left} ${plot.bottom} L ${plot.right} ${plot.top}"/>
        <path class="ad-curve" d="${curve}"/>
      </svg>
      <div class="ad-key"><span>선택한 모델</span><span>무작위 기준</span></div>`);
  }

  window.renderAdminDetail = function renderAdminDetail(row) {
    document.getElementById("detail-title").textContent = row.model === "KNN" ? "KNN (k=3)" : row.model;
    const training = row.smote === "적용" ? "학습(SMOTE 적용 후)" : "학습";
    document.getElementById("detail-conditions").textContent =
      `이상치 ${row.limit}개 이상 제거 · ${row.impute} 대체 · ${row.sampling} 추출 · SMOTE ${row.smote} · ${training} ${count.format(row.train)}행 · 테스트 ${count.format(row.test)}행`;
    renderMatrix(document.getElementById("detail-matrix"), row);
    renderRoc(document.getElementById("detail-roc"), row);
  };
})();
