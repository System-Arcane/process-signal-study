(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const meta = window.STUDY.meta;
  const sections = [...document.querySelectorAll("section[data-title]")];
  const contents = byId("contents");
  const appendices = byId("appendices");
  const more = byId("appendix-open");
  const prefersReduced = matchMedia("(prefers-reduced-motion: reduce)");
  let motion = !prefersReduced.matches;

  function choices(host, options, first, update) {
    const buttons = options.map(([key, label]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.addEventListener("click", () => select(key));
      byId(host).append(button);
      return button;
    });
    function select(key) {
      buttons.forEach((btn, i) => btn.setAttribute("aria-pressed", options[i][0] === key));
      update(key);
    }
    select(first);
  }

  const profileLabels = {
    Barrel_Temperature_2: "배럴 온도 2", Plasticizing_Position: "가소화 위치",
    Clamp_Close_Time: "금형 닫힘 시간"
  };
  const profiles = meta.profiles;
  const profileUnits = {Barrel_Temperature_2: "°C", Plasticizing_Position: "mm", Clamp_Close_Time: "초"};
  choices("profile-options", profiles.map(p => [p.key, profileLabels[p.key] || p.key]), profiles[0].key, key => {
    const profile = profiles.find(p => p.key === key);
    const good = profile.goodBins.map(n => 100 * n / profile.goodCount);
    const fail = profile.failBins.map(n => 100 * n / profile.failCount);
    const ceiling = Math.ceil(Math.max(...good, ...fail) / 10) * 10;
    const name = profileLabels[key] || key;
    byId("profile-name").textContent = name;
    byId("profile-r").textContent = "r = " + profile.r.toFixed(3);
    byId("hist-scale").textContent = ceiling + "%";
    const bars = good.map((pct,i) => {
      const pair = document.createElement("div");
      const left = document.createElement("i"), right = document.createElement("i");
      left.style.height = (100*pct/ceiling) + "%";
      right.style.height = (100*fail[i]/ceiling) + "%";
      pair.title = profile.edges[i].toFixed(2) + "–" + profile.edges[i+1].toFixed(2)
        + " · 양품 " + pct.toFixed(1) + "% / 불량 " + fail[i].toFixed(1) + "%";
      pair.append(left,right);
      return pair;
    });
    byId("hist").replaceChildren(...bars);
    byId("hist").setAttribute("aria-label", name + " 히스토그램. " + bars.map(b => b.title).join(". "));
    byId("hist-low").textContent = profile.edges[0].toFixed(2) + " " + profileUnits[key];
    byId("hist-high").textContent = profile.edges.at(-1).toFixed(2) + " " + profileUnits[key];
    byId("hist-note").textContent = "관측된 양품 " + profile.goodCount + "개와 불량 " + profile.failCount
      + "개를 집단별로 각각 100%로 두고, 같은 구간에 속한 비율을 비교했다.";
  });

  const imputationText = {
    mean: "학습 표본에서 관측된 사이클 시간의 평균을 사용한다.",
    median: "학습 표본의 사이클 시간을 정렬해 가운데 값을 사용한다.",
    linear: "다른 공정 변수와 사이클 시간의 관계를 선형식으로 학습해 빈 값을 예측한다.",
    tree: "학습 행의 사이클 시간 제곱오차를 가장 많이 줄이는 변수와 기준값으로 나눈 뒤, 마지막 잎의 평균을 사용한다.",
    knn: "다른 센서값을 표준화하고, 가장 비슷한 학습 제품 3개의 관측 사이클 시간을 평균한다."
  };
  choices("impute-options", [["mean","대표값(평균)"],["median","중앙값"],["linear","선형회귀"],["tree","결정나무"],["knn","KNN"]], "tree", key => {
    byId("impute-value").textContent = meta.example.predictions[key].toFixed(3);
    byId("impute-desc").textContent = imputationText[key];
  });
  const extractionText = {
    random: "양불을 구분하지 않고 학습 후보 제품에서 무작위로 뽑는다.",
    systematic: "제품을 생산 시간순으로 정렬하고 무작위 시작점에서 일정 간격으로 뽑는다.",
    stratified: "양품과 불량을 나눈 뒤 각 집단의 비율을 유지하도록 뽑는다."
  };
  choices("extract-options", [["random","단순임의"],["systematic","계통"],["stratified","층화"]], "random", key => {
    const sample = meta.samples[key];
    byId("extract-desc").textContent = extractionText[key];
    byId("extract-bar").style.width = (100 * sample.good / meta.sampleSize) + "%";
    byId("extract-good").textContent = sample.good;
    byId("extract-bad").textContent = sample.fail;
  });
  choices("smote-options", [["off","미적용"],["on","SMOTE 적용"]], "off", key => {
    const {good, fail} = meta.samples.stratified;
    const count = key === "on" ? good : fail;
    byId("smote-bar").style.width = (100 * count / good) + "%";
    byId("smote-bad").textContent = count;
  });
  const models = {
    tree: "센서값을 기준으로 양품과 불량이 잘 갈라지는 질문을 차례로 선택한다. 제품이 도달한 마지막 잎에서 더 많은 범주로 판정한다.",
    forest: "복원추출한 학습 표본과 무작위 변수 후보로 결정나무 100개를 만든다. 나무들의 예측 확률을 평균해 양불을 판정한다.",
    knn: "센서값을 표준화한 뒤 가장 가까운 학습 제품 5개를 찾는다. 그중 더 많은 범주로 양품 또는 불량을 판정한다."
  };
  choices("model-options", [["tree","결정나무"],["forest","랜덤포레스트"],["knn","KNN"]], "tree", key => {
    byId("model-desc").textContent = models[key];
  });

  function showExtras(open) {
    appendices.hidden = !open;
    more.setAttribute("aria-expanded", open);
    more.textContent = open ? "예비 페이지 접기" : "예비 페이지 3개 열기";
  }
  more.addEventListener("click", () => {
    const open = appendices.hidden;
    showExtras(open);
    if (open) location.hash = "extra-1";
  });
  function unhideLinkedPage() {
    if (/^#extra-[123]$/.test(location.hash)) {
      showExtras(true);
      byId(location.hash.slice(1)).scrollIntoView();
    }
  }
  sections.forEach(section => {
    const link = document.createElement("a");
    link.href = "#" + section.id;
    link.textContent = section.dataset.title;
    link.addEventListener("click", () => {
      if (appendices.contains(section)) showExtras(true);
      contents.close();
    });
    byId("menu-links").append(link);
  });
  byId("menu-open").addEventListener("click", () => {
    contents.showModal();
    byId("menu-open").setAttribute("aria-expanded", "true");
  });
  byId("menu-close").addEventListener("click", () => contents.close());
  contents.addEventListener("close", () => byId("menu-open").setAttribute("aria-expanded", "false"));
  contents.addEventListener("click", e => {
    if (e.target !== contents) return;
    const rect = contents.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) contents.close();
  });
  function setMotion(enabled) {
    motion = enabled;
    document.documentElement.dataset.motion = motion ? "on" : "off";
    byId("motion").setAttribute("aria-pressed", String(motion));
    byId("motion-label").textContent = motion ? "모션 정지" : "모션 재생";
    window.dispatchEvent(new CustomEvent("scene-motion", {detail:motion}));
  }
  byId("motion").addEventListener("click", () => setMotion(!motion));
  prefersReduced.addEventListener("change", event => setMotion(!event.matches));
  setMotion(motion);
  function visibleSections() { return sections.filter(section => !section.closest("[hidden]")); }
  function currentSection(list) {
    const threshold = Math.min(180, innerHeight * .28);
    return list.reduce((last, section, index) => section.getBoundingClientRect().top <= threshold ? index : last, 0);
  }
  window.addEventListener("keydown", event => {
    if (contents.open || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest("input, select, button, textarea, [contenteditable=true]")) return;
    if (!["ArrowRight","ArrowLeft"].includes(event.key)) return;
    event.preventDefault();
    const list = visibleSections();
    const index = currentSection(list) + (event.key === "ArrowRight" ? 1 : -1);
    if (list[index]) location.hash = list[index].id;
  });
  window.addEventListener("hashchange", unhideLinkedPage);
  if (location.hash) unhideLinkedPage();
  let pending = false;
  const story = byId("story");
  function updateScroll() {
    pending = false;
    const y = window.scrollY;
    const full = document.documentElement.scrollHeight - innerHeight;
    document.documentElement.style.setProperty("--progress", full > 0 ? y / full : 0);
    const fraction = Math.min(1, Math.max(0, y / Math.max(1, story.offsetHeight - innerHeight)));
    window.dispatchEvent(new CustomEvent("scene-progress", {detail:fraction}));
    const visible = visibleSections();
    const active = visible[currentSection(visible)].id;
    let topLink = "";
    if (["overview", "signals"].includes(active)) topLink = "#overview";
    if (["missing", "sampling", "smote", "models"].includes(active)) topLink = "#missing";
    if (["performance", "conclusion"].includes(active)) topLink = "#performance";
    document.querySelectorAll(".mast nav a").forEach(link => {
      if (link.hash === topLink) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    });
  }
  function scheduleScroll() {
    if (!pending) { pending = true; requestAnimationFrame(updateScroll); }
  }
  window.addEventListener("scroll", scheduleScroll, {passive:true});
  window.addEventListener("resize", scheduleScroll);
  updateScroll();
})();
