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
