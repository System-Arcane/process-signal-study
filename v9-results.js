document.addEventListener("sensor-run-selected", event => {
  const row = event.detail;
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
