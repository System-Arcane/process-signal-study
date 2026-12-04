(async () => {
  "use strict";
  const host = document.querySelector("[data-common-results]");
  if (!host) return;
  host.textContent = "공통 시험 결과를 불러오는 중입니다.";
  try {
    const response = await fetch("common-models.json?v=448");
    if (!response.ok) throw new Error("HTTP " + response.status);
    const study = await response.json();
    const columns = [
      ["모델","모델"], ["입력","입력"], ["TP","불량 검출"], ["FP","양품 오경보"],
      ["정확도","정확도"], ["정밀도","정밀도"], ["재현율","재현율"], ["F1","F1"], ["ROC_AUC","AUC"]
    ];
    const scroll = document.createElement("div");
    scroll.className = "study-table-wrap";
    scroll.tabIndex = 0;
    scroll.setAttribute("role","region");
    scroll.setAttribute("aria-label","여섯 모델 성능표");
    const table = document.createElement("table");
    table.className = "study-table";
    table.createCaption().textContent = "모델을 선택하면 혼동행렬과 ROC 곡선이 바뀝니다.";
    const head = table.createTHead().insertRow();
    for (const [,title] of columns) {
      const th = document.createElement("th");
      th.scope = "col";
      th.textContent = title;
      head.append(th);
    }
    const body = table.createTBody();
    const detail = document.createElement("div");
    const label = document.createElement("h3");
    const matrix = document.createElement("div"), roc = document.createElement("div");
    detail.className = "common-diagnostics";
    detail.append(matrix,roc);
    const buttons = new Map();
    function select(row) {
      for (const [name,button] of buttons) button.setAttribute("aria-pressed",String(name === row.모델));
      label.textContent = row.모델 + " · v9 공통 시험 " + study.test + "개";
      window.renderStudyDiagnostics(matrix,roc,{tn:row.TN, fp:row.FP, fn:row.FN, tp:row.TP, auc:row.ROC_AUC, roc:row.roc});
    }
    for (const row of study.rows) {
      const tr = body.insertRow();
      for (const [key] of columns) {
        const cell = tr.insertCell();
        if (key === "모델") {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = row.모델;
          button.addEventListener("click",() => select(row));
          cell.append(button);
          buttons.set(row.모델, button);
        } else if (key === "TP" || key === "FP") {
          cell.textContent = row[key] + " / " + (key === "TP" ? study.fail : study.good);
        } else {
          cell.textContent = key === "입력" ? row[key].replace("이미지", "합성 이미지") : row[key].toFixed(3);
        }
      }
    }
    scroll.append(table);
    host.replaceChildren(scroll,label,detail);
    select(study.rows.find(row => row.모델 === "오토인코더"));
  } catch (error) {
    host.textContent = "공통 시험 결과를 불러오지 못했습니다. 새로고침해 주세요.";
    console.error(error);
  }
})();
