"use strict";

const byId = id => document.getElementById(id);
const dimensions = {
  limit: [2, 3, 4, 5, 6, 7],
  impute: ["평균", "클래스", "선형회귀", "결정나무", "KNN"],
  sampling: ["단순임의", "계통", "층화"],
  smote: ["미적용", "적용"],
  model: ["결정나무", "랜덤포레스트", "KNN"]
};
const metricNames = {accuracy:"정확도", precision:"정밀도", recall:"재현율", f1:"F1", auc:"AUC"};
const defaults = {limit:"4", impute:"평균", sampling:"층화", smote:"미적용", model:""};
const pageSize = 12;
let experiments = [];
let matches = [];
let selected;
let page = 0;

function optionLabel(key, value) {
  if (key === "limit") return value + "개 이상";
  if (key === "model" && value === "KNN") return "KNN (k=3)";
  return value;
}

function configure() {
  for (const [key, values] of Object.entries(dimensions)) {
    const select = byId(key);
    select.add(new Option("전체", ""));
    for (const value of values) select.add(new Option(optionLabel(key, value), value));
    select.value = defaults[key];
    select.addEventListener("change", filter);
  }
  for (const [field, name] of Object.entries(metricNames)) byId("sort").add(new Option(name, field));
  byId("sort").value = "f1";
  byId("sort").addEventListener("change", filter);
  byId("show-all").addEventListener("click", () => {
    for (const key of Object.keys(dimensions)) byId(key).value = "";
    filter();
  });
  byId("prev").addEventListener("click", () => showPage(page - 1));
  byId("next").addEventListener("click", () => showPage(page + 1));
}

function filter() {
  const metric = byId("sort").value;
  matches = experiments.filter(row => Object.keys(dimensions).every(key =>
    !byId(key).value || String(row[key]) === byId(key).value
  )).sort((a,b) => b[metric] - a[metric]);
  byId("count").textContent = matches.length + " / " + experiments.length + "건";
  byId("class-note").hidden = !matches.some(row => row.impute === "클래스");
  byId("split-note").hidden = Boolean(byId("limit").value && byId("sampling").value);
  showPage(0);
}

function showPage(index) {
  page = index;
  const start = page * pageSize;
  const visible = matches.slice(start, start + pageSize);
  const tbody = byId("rows");
  tbody.replaceChildren();
  const sort = byId("sort").value;
  for (const item of visible) {
    const row = tbody.insertRow();
    const cell = row.insertCell();
    const button = document.createElement("button");
    button.type = "button";
    button.className = "model-button";
    button.textContent = optionLabel("model", item.model) + " ↘";
    const condition = "이상치 " + item.limit + "개 · " + item.impute + " 대체 · " + item.sampling + " · SMOTE " + item.smote;
    button.setAttribute("aria-label", button.textContent + " " + condition + " 상세 보기");
    button.setAttribute("aria-controls", "detail");
    button.addEventListener("click", () => {
      select(item, row);
      byId("detail-title").setAttribute("tabindex", "-1");
      byId("detail-title").focus({preventScroll:true});
      byId("detail").scrollIntoView({block:"start"});
    });
    const subtitle = document.createElement("span");
    subtitle.className = "conditions";
    subtitle.textContent = condition;
    cell.append(button, subtitle);
    for (const metric of Object.keys(metricNames)) {
      const td = row.insertCell();
      td.textContent = item[metric].toFixed(4);
      if (metric === sort) td.className = "metric-active";
    }
  }
  const pages = Math.ceil(matches.length / pageSize);
  byId("pages").hidden = pages < 2;
  byId("page").textContent = (page + 1) + " / " + pages;
  byId("prev").disabled = page === 0;
  byId("next").disabled = page + 1 >= pages;
  byId("detail").hidden = !visible.length;
  if (visible.length) select(visible[0], tbody.rows[0]);
}

function select(item, row) {
  if (selected) {
    selected.classList.remove("selected");
    selected.querySelector("button").setAttribute("aria-pressed","false");
  }
  selected = row;
  row.classList.add("selected");
  row.querySelector("button").setAttribute("aria-pressed","true");
  window.renderAdminDetail(item);
}

async function start() {
  try {
    const response = await fetch("./admin-results.json");
    if (!response.ok) throw new Error("HTTP " + response.status);
    experiments = await response.json();
    if (!Array.isArray(experiments) || !experiments.length) throw new Error("Empty dataset");
    configure();
    filter();
    byId("status").hidden = true;
  } catch (error) {
    console.error(error);
    byId("status").textContent = "실험 결과를 불러오지 못했습니다. 페이지를 새로 고쳐주세요.";
    byId("status").hidden = false;
  }
}
start();
