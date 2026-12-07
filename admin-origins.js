"use strict";

(() => {
  const section = document.getElementById("origin-comparison");
  const tbody = document.getElementById("origin-rows");
  const methods = ["평균", "선형회귀", "결정나무", "KNN", "클래스"];
  let activeRows = null;
  let published = [];

  function render() {
    const source = activeRows ?? published;
    const rows = methods.map(method => source.find(row => row.impute === method && row.origins));
    section.hidden = rows.some(row => !row);
    tbody.replaceChildren();
    if (section.hidden) return;
    for (const row of rows) {
      const {originalDetected, originalTotal, addedDetected, addedTotal} = row.origins;
      const tr = tbody.insertRow();
      const heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = row.impute;
      tr.append(heading);
      for (const value of [originalDetected + " / " + originalTotal, addedDetected + " / " + addedTotal,
                           row.fp, row.f1.toFixed(4)]) {
        tr.insertCell().textContent = value;
      }
    }
  }

  window.showAdminOrigins = rows => {
    activeRows = rows;
    render();
  };
  fetch("./admin-origins.json?v=v15-round2")
    .then(response => {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    })
    .then(reference => {
      published = reference.published;
      render();
    })
    .catch(error => console.error("기존·보강 불량 게시 결과를 불러올 수 없습니다.", error));
})();
