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
    table.createCaption().textContent = "공통 시험 조건 · IQR 이상치 제외 없음 · 양불 비율을 유지한 70:30 층화추출(시드 1234)";
    const training = document.createElement("p");
    training.className = "fine";
    training.textContent = "결정나무·랜덤포레스트·KNN은 학습 데이터의 중앙값으로 결측치를 채우고 학습에만 SMOTE를 적용했다. 오토인코더는 양품으로 학습했고, 이미지 MLP·CNN은 불량 이미지를 반복 추출했다.";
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
    const cutoff = document.createElement("p");
    cutoff.className = "fine";
    const matrix = document.createElement("div"), roc = document.createElement("div");
    detail.className = "common-diagnostics";
    detail.append(matrix,roc);
    const buttons = new Map();
    function select(row) {
      for (const [name,button] of buttons) button.setAttribute("aria-pressed",String(name === row.모델));
      label.textContent = row.모델 + " · v9 공통 시험 " + study.test + "개";
      const threshold = row.임계값.toFixed(3);
      if (row.모델 === "오토인코더") {
        cutoff.textContent = "경보 기준은 양품 검증 자료의 복원오차 95백분위수(" + threshold + ")다. 이 값을 넘으면 불량 경보를 낸다.";
      } else if (row.모델 === "MLP" || row.모델 === "CNN") {
        cutoff.textContent = "학습 자료의 3겹 교차검증에서 불량 F1이 가장 높았던 경보 기준은 " + threshold + "이다. 이 기준을 공통 시험 제품에 적용했다.";
      } else {
        cutoff.textContent = "학습한 분류기의 기본 양불 판정을 사용했다. 불량 확률이 0.5를 넘으면 불량으로 분류한다.";
      }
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
    host.replaceChildren(training,scroll,label,cutoff,detail);
    select(study.rows.find(row => row.모델 === "오토인코더"));
  } catch (error) {
    host.textContent = "공통 시험 결과를 불러오지 못했습니다. 새로고침해 주세요.";
    console.error(error);
  }
})();
