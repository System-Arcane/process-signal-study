(async () => {
  "use strict";
  const byId = id => document.getElementById(id);
  const conditions = {...window.INTEGRATED.meta.conditions};
  const factors = [
    ["limit", "이상치 제외 기준", [2, 3, 4, 5, 6, 7]],
    ["impute", "결측치 대체", ["클래스", "평균", "선형회귀", "결정나무", "KNN"]],
    ["sampling", "추출 방식", ["단순임의", "계통", "층화"]],
    ["smote", "SMOTE", ["미적용", "적용"]],
    ["model", "분류 모델", ["결정나무", "랜덤포레스트", "KNN"]]
  ];
  const scores = [
    ["accuracy", "정확도", "전체 시험 제품 중 판정을 맞힌 비율"],
    ["precision", "정밀도", "불량 경보를 받은 제품 중 실제 불량 비율"],
    ["recall", "재현율", "실제 불량 중 경보가 발생한 비율"],
    ["f1", "불량 F1", "불량 정밀도와 재현율의 조화평균"]
  ];
  const status = byId("run-status");
  try {
    const response = await fetch("admin-results.json?v=v9");
    if (!response.ok) throw new Error(String(response.status));
    const rows = await response.json();
    function show() {
      const peers = rows.filter(row => factors.every(([key]) => key === "model" || row[key] === conditions[key]));
      const row = peers.find(item => item.model === conditions.model);
      window.renderAdminDetail(row);
      window.renderAdminComparison(peers);
      byId("metric-condition").textContent = row.model + " · " + byId("detail-conditions").textContent;
      byId("leak-note").textContent = row.impute === "클래스" ? "클래스 대체는 시험 제품의 실제 양불을 사용했다. 현장에서 같은 방식으로 대체하려면 검사 정답이 필요하다." : "";
      byId("scorecards").replaceChildren(...scores.map(([key, name, meaning]) => {
        const item = document.createElement("div");
        const label = document.createElement("strong"), value = document.createElement("b"), note = document.createElement("span");
        label.textContent = name;
        value.textContent = row[key].toFixed(3);
        note.textContent = meaning;
        item.append(label, value, note);
        return item;
      }));
      status.textContent = "시험 제품 " + row.test + "개 · 실제 양품 " + (row.tn + row.fp) + "개 · 실제 불량 " + (row.fn + row.tp) + "개";
    }
    for (const [key, title, values] of factors) {
      const label = document.createElement("label"), select = document.createElement("select");
      label.textContent = title;
      select.id = "run-" + key;
      for (const value of values) select.add(new Option(key === "limit" ? value + "개 이상" : value, value));
      select.value = conditions[key];
      select.addEventListener("change", () => {
        conditions[key] = key === "limit" ? Number(select.value) : select.value;
        show();
      });
      label.append(select);
      byId("run-filters").append(label);
    }
    show();
  } catch (error) {
    status.textContent = "실험 결과를 표시하지 못했습니다. 페이지를 새로고침해 주세요.";
    console.error(error);
  }
})();
