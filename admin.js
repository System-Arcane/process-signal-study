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
const conditionNames = {model:"모델", limit:"이상치 기준", impute:"결측치 대체", sampling:"추출 방식", smote:"SMOTE"};
const columns = {...conditionNames, ...metricNames};
const collator = new Intl.Collator("ko", {numeric:true});
let sortKey = "f1";
let ascending = false;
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
    for (const key of Object.keys(dimensions)) byId(key).value = "";
    filter();
  });
  byId("prev").addEventListener("click", () => showPage(page - 1));
  byId("next").addEventListener("click", () => showPage(page + 1));
}

function filter() {
  for (const button of byId("column-heads").querySelectorAll("button")) {
    const th = button.parentElement;
    if (button.dataset.key === sortKey) th.setAttribute("aria-sort", ascending ? "ascending" : "descending");
    else th.removeAttribute("aria-sort");
  }
  matches = experiments.filter(row => Object.keys(dimensions).every(key =>
    !byId(key).value || String(row[key]) === byId(key).value
  )).sort((a,b) => {
    const left = a[sortKey], right = b[sortKey];
    const order = typeof left === "number" ? left - right : collator.compare(left, right);
    return ascending ? order : -order;
  });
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
    cell.append(button);
    for (const key of ["limit", "impute", "sampling", "smote"]) {
      row.insertCell().textContent = optionLabel(key, item[key]);
    }
    for (const metric of Object.keys(metricNames)) {
      const td = row.insertCell();
      td.textContent = item[metric].toFixed(4);
      if (metric === sortKey) td.className = "metric-active";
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
  const peers = matches.filter(other => other.limit === item.limit && other.impute === item.impute
    && other.sampling === item.sampling && other.smote === item.smote);
  window.renderAdminComparison(peers);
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
