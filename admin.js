"use strict";

const byId = id => document.getElementById(id);
const detailPanel = byId("detail");
const recallGrid = byId("recall-by-method");
const additionalButton = byId("show-additional");
const dimensions = {
  limit: [2, 3, 4, 5, 6, 7],
  impute: ["평균", "클래스", "선형회귀", "결정나무", "KNN"],
  sampling: ["단순임의", "계통", "층화"],
  smote: ["미적용", "적용"],
  model: ["결정나무", "랜덤포레스트", "KNN"]
};
const metricNames = {accuracy:"정확도", precision:"정밀도", recall:"재현율", f1:"F1", auc:"AUC"};
const conditionNames = {model:"모델", limit:"이상치 기준", impute:"결측치 대체", sampling:"추출 방식", smote:"SMOTE"};
const columns = {...conditionNames, tp:"불량 검출", fp:"양품 오경보", ...metricNames};
const collator = new Intl.Collator("ko", {numeric:true});
let sortKey = "f1";
let ascending = false;
let experiments = [];
let matches = [];
let selected;

const filterInputs = Object.fromEntries(
  Array.from(document.querySelectorAll("select[data-factor]"), input => [input.dataset.factor, input])
);

// The presentation and the CSV rerun show only the sensor classification grid.
function additionalResults() {
  const {models, cohort, ae} = window.INTEGRATED.meta.matchedComparison;
  return models.filter(m => m.name === "오토인코더" || m.name === "CNN").map(m => ({
    additional:true, model:m.name, input:m.name === "CNN" ? "합성 이미지 448×64" : "공정 센서",
    limit:window.INTEGRATED.meta.referenceLimit, impute:m.imputation, sampling:"계통", smote:"미적용",
    train:m.name === "CNN" ? cohort.train.n : ae.normal_fit, test:cohort.test.n,
    tn:m.tn, fp:m.fp, fn:m.fn, tp:m.tp, accuracy:m.accuracy, precision:m.precision,
    recall:m.recall, f1:m.f1, auc:m.roc_auc, roc:m.roc, threshold:m.threshold
  }));
}

function prepareDownload(rows) {
  const link = byId("download-published");
  const fields = {...conditionNames, input:"입력", train:"학습 행", test:"시험 제품",
    tn:"TN", fp:"FP", fn:"FN", tp:"TP", ...metricNames};
  const records = [Object.values(fields)];
  for (const row of rows) {
    records.push(Object.keys(fields).map(key => key === "input" ? (row.input || "공정 센서") : row[key]));
  }
  const csv = records.map(record => record.join(",")).join("\r\n");
  link.href = URL.createObjectURL(new Blob(["\uFEFF", csv], {type:"text/csv;charset=utf-8"}));
  link.hidden = false;
}

function optionLabel(key, value) {
  if (key === "limit") return value + "개 이상";
  if (key === "model" && value === "KNN") return "KNN (k=3)";
  return value;
}

function configure() {
  for (const [key, values] of Object.entries(dimensions)) {
    const select = filterInputs[key];
    select.add(new Option("전체", ""));
    for (const value of values) select.add(new Option(optionLabel(key, value), value));
    select.addEventListener("change", () => filter());
  }
  if (additionalButton) {
    for (const [key, value, label] of [
      ["impute", "해당 없음", "해당 없음"],
      ["model", "additional", "오토인코더·CNN"],
      ["model", "오토인코더", "오토인코더"],
      ["model", "CNN", "CNN"]
    ]) {
      const opt = new Option(label, value);
      opt.dataset.additional = "";
      filterInputs[key].add(opt);
    }
    additionalButton.addEventListener("click", () => {
      for (const input of Object.values(filterInputs)) input.value = "";
      filterInputs.model.value = "additional";
      filter();
    });
  }
  for (const [key, label] of Object.entries(columns)) {
    const th = document.createElement("th");
    th.scope = "col";
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.dataset.key = key;
    button.addEventListener("click", () => {
      ascending = key === sortKey ? !ascending : !(key in metricNames);
      sortKey = key;
      filter();
    });
    th.append(button);
    byId("column-heads").append(th);
  }
  byId("show-all").addEventListener("click", () => {
    for (const key of Object.keys(dimensions)) filterInputs[key].value = "";
    filter();
  });
}

function bestFieldCandidate(runs) {
  return runs.filter(run => run.impute !== "클래스" && run.recall >= 0.8 && run.auc >= 0.95)
    .sort((a, b) => b.f1 - a.f1 || b.auc - a.auc)[0];
}

function showReferenceResults() {
  const limit = window.INTEGRATED.meta.referenceLimit;
  for (const input of Object.values(filterInputs)) input.value = "";
  filterInputs.limit.value = String(limit);
  filter(bestFieldCandidate(experiments.filter(run => run.limit === limit && !run.additional)));
}

function filter(preferred) {
  for (const button of byId("column-heads").querySelectorAll("button")) {
    const th = button.parentElement;
    if (button.dataset.key === sortKey) th.setAttribute("aria-sort", ascending ? "ascending" : "descending");
    else th.removeAttribute("aria-sort");
  }
  matches = experiments.filter(row => Object.keys(dimensions).every(key => {
    const value = filterInputs[key].value;
    if (key === "model" && value === "additional") return row.additional;
    return !value || String(row[key]) === value;
  })).sort((a,b) => {
    const left = a[sortKey], right = b[sortKey];
    const order = typeof left === "number" ? left - right : collator.compare(left, right);
    return ascending ? order : -order;
  });
  byId("count").textContent = matches.length + " / " + experiments.length + "건";
  byId("class-note").hidden = !matches.some(row => row.impute === "클래스");
  byId("split-note").hidden = Boolean(filterInputs.limit.value && filterInputs.sampling.value);
  renderRows(preferred);
}

function renderRows(preferred) {
  const tbody = byId("rows");
  tbody.replaceChildren();
  for (const item of matches) {
    const row = tbody.insertRow();
    const cell = row.insertCell();
    const button = document.createElement("button");
    button.type = "button";
    button.className = "model-button";
    button.textContent = optionLabel("model", item.model) + " ↘";
    const condition = "이상치 " + item.limit + "개 · " + item.impute + " 대체 · " + item.sampling + " · SMOTE " + item.smote;
    button.setAttribute("aria-label", button.textContent + " " + condition + (detailPanel ? " 상세 보기" : " 재현율 비교표 보기"));
    button.setAttribute("aria-controls", (detailPanel || recallGrid).id);
    button.addEventListener("click", () => {
      select(item, row);
      if (!detailPanel) recallGrid.closest("details").open = true;
      const heading = detailPanel ? byId("detail-title") : recallGrid.querySelector("h3");
      heading.setAttribute("tabindex", "-1");
      heading.focus({preventScroll:true});
      (detailPanel || recallGrid).scrollIntoView({block:"start"});
    });
    cell.append(button);
    if (item.additional) {
      const input = document.createElement("small");
      input.className = "model-input";
      input.textContent = item.input;
      cell.append(input);
    }
    for (const key of ["limit", "impute", "sampling", "smote"]) {
      row.insertCell().textContent = optionLabel(key, item[key]);
    }
    row.insertCell().textContent = item.tp + " / " + (item.tp + item.fn);
    row.insertCell().textContent = item.fp + " / " + (item.tn + item.fp);
    for (const metric of Object.keys(metricNames)) {
      const td = row.insertCell();
      td.textContent = item[metric].toFixed(4);
      if (metric === sortKey) td.className = "metric-active";
    }
  }
  tbody.closest(".table-wrap").scrollTop = 0;
  if (detailPanel) {
    detailPanel.hidden = !matches.length;
    byId("compare-roc").hidden = !matches.length;
  }
  if (matches.length) {
    const index = Math.max(0, matches.indexOf(preferred));
    select(matches[index], tbody.rows[index]);
  }
}

function select(item, row) {
  if (selected) {
    selected.classList.remove("selected");
    selected.querySelector("button").setAttribute("aria-pressed","false");
  }
  selected = row;
  row.classList.add("selected");
  row.querySelector("button").setAttribute("aria-pressed","true");
  if (detailPanel) {
    const peers = item.additional ? experiments.filter(other => other.additional)
      : experiments.filter(other => !other.additional && other.limit === item.limit && other.impute === item.impute
        && other.sampling === item.sampling && other.smote === item.smote);
    window.renderAdminComparison(peers);
    window.renderAdminDetail(item);
  }
  document.dispatchEvent(new CustomEvent("sensor-run-selected", {detail:{row:item, runs:experiments}}));
}

async function start() {
  configure();
  let published = [];
  let additions = [];
  function displayRows(rows, isPublished) {
    experiments = isPublished ? rows.concat(additions) : rows;
    if (additionalButton) {
      additionalButton.disabled = !isPublished;
      for (const opt of document.querySelectorAll("option[data-additional]")) opt.disabled = !isPublished;
    }
    showReferenceResults();
  }
  try {
    const response = await fetch("./admin-results.json?v=v15");
    if (!response.ok) throw new Error("HTTP " + response.status);
    published = await response.json();
    if (!Array.isArray(published) || !published.length) throw new Error("Empty dataset");
    if (additionalButton) {
      additions = additionalResults();
      prepareDownload(published.concat(additions));
    }
    displayRows(published, true);
    byId("status").hidden = true;
  } catch (error) {
    console.error(error);
    byId("status").textContent = "실험 결과를 불러오지 못했습니다. 페이지를 새로 고쳐주세요.";
    byId("status").hidden = false;
  }
  if (typeof setupRerun !== "function") return;
  setupRerun(published, (rows, isPublished) => {
    displayRows(rows, isPublished);
    byId("status").hidden = true;
  });
}
start();
