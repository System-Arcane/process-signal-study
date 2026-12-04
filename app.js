(() => {
  "use strict";
  const byId = id => document.getElementById(id);
  const integrated = window.INTEGRATED;
  const study = integrated || window.STUDY;
  const meta = study.meta;
  const sections = [...document.querySelectorAll("section[data-title]")];
  const prefersReduced = matchMedia("(prefers-reduced-motion: reduce)");
  let motion = !prefersReduced.matches;
  let destination = null;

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
    Barrel_Temperature_5: "배럴 온도 5", Plasticizing_Time: "가소화 시간",
    Barrel_Temperature_2: "배럴 온도 2", Plasticizing_Position: "가소화 위치",
    Clamp_Close_Time: "금형 닫힘 시간"
  };
  if (integrated) {
    const cohorts = meta.cohorts;
    choices("cohort-options", cohorts.map(row => [row["이상치 기준"], row["이상치 기준"] + "개"]), 4, limit => {
      const row = cohorts.find(item => item["이상치 기준"] === limit);
      byId("cohort-drop").textContent = "−" + row["삭제 행"];
      byId("cohort-keep").textContent = row["남은 행"];
      byId("cohort-balance").textContent = "남은 제품은 양품 " + row["양품"] + "개와 불량 " + row["불량"] + "개다.";
    });
  }
  const profiles = meta.profiles;
  const profileUnits = {Barrel_Temperature_5: "°C", Plasticizing_Time: "초", Barrel_Temperature_2: "°C", Plasticizing_Position: "mm", Clamp_Close_Time: "초"};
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
    byId("hist-note").textContent = "평균은 양품 " + profile.meanGood.toFixed(2) + " " + profileUnits[key]
      + ", 불량 " + profile.meanFail.toFixed(2) + " " + profileUnits[key]
      + "다. 관측된 양품 " + profile.goodCount + "개와 불량 " + profile.failCount + "개를 집단별 100%로 두고 비교했다.";
  });

  const imputationText = integrated ? {
    mean: "가소화 시간이 관측된 제품들의 평균을 사용한다.",
    class: "제품의 실제 양불을 확인하고 같은 범주의 평균을 사용한다. 시험 제품의 정답도 참조한다.",
    linear: "가소화 시간과 상관이 높은 센서 세 개로 선형회귀식을 학습한다.",
    tree: "나머지 센서를 입력으로 사용해 가소화 시간을 예측하는 회귀나무를 학습한다.",
    knn: "값을 알고 있는 제품 일부를 검증용으로 남겨 센서 조합과 이웃 수를 고른 뒤, 가까운 제품들의 값으로 추정한다."
  } : {
    mean: "학습 표본에서 관측된 사이클 시간의 평균을 사용한다.",
    median: "학습 표본의 사이클 시간을 정렬해 가운데 값을 사용한다.",
    linear: "다른 공정 변수와 사이클 시간의 관계를 선형식으로 학습해 빈 값을 예측한다.",
    tree: "학습 행의 사이클 시간 제곱오차를 가장 많이 줄이는 변수와 기준값으로 나눈 뒤, 마지막 잎의 평균을 사용한다.",
    knn: "다른 센서값을 표준화하고, 가장 비슷한 학습 제품 3개의 관측 사이클 시간을 평균한다."
  };
  choices("impute-options", [["mean","대표값(평균)"],integrated ? ["class","클래스 평균"] : ["median","중앙값"],["linear","선형회귀"],["tree","결정나무"],["knn","KNN"]], "tree", key => {
    byId("impute-value").textContent = meta.example.predictions[key].toFixed(3);
    byId("impute-desc").textContent = imputationText[key];
  });
  const extractionText = integrated ? {
    random: "양불을 구분하지 않고 무작위로 제품을 뽑아 시험 세트를 구성한다.",
    systematic: "현재 행 순서에서 무작위 시작점을 고른 뒤 일정 간격으로 시험 제품을 뽑는다.",
    stratified: "양품과 불량의 비율이 유지되도록 각 집단에서 시험 제품을 뽑는다."
  } : {
    random: "양불을 구분하지 않고 학습 후보 제품에서 무작위로 뽑는다.",
    systematic: "제품을 생산 시간순으로 정렬하고 무작위 시작점에서 일정 간격으로 뽑는다.",
    stratified: "양품과 불량을 나눈 뒤 각 집단의 비율을 유지하도록 뽑는다."
  };
  choices("extract-options", [["random","단순임의"],["systematic","계통"],["stratified","층화"]], "random", key => {
    const sample = meta.samples[key];
    byId("extract-desc").textContent = extractionText[key] + (integrated ? " 시험은 양품 " + sample.testGood + "개, 불량 " + sample.testFail + "개다. 아래는 학습 표본이다." : "");
    byId("extract-bar").style.width = (100 * sample.good / meta.sampleSize) + "%";
    byId("extract-good").textContent = sample.good;
    byId("extract-bad").textContent = sample.fail;
  });
  choices("smote-options", [["off","미적용"],["on","SMOTE 적용"]], "off", key => {
    const {good, fail} = meta.samples.stratified;
    if (integrated) byId("smote-good").textContent = good;
    const count = key === "on" ? good : fail;
    byId("smote-bar").style.width = (100 * count / good) + "%";
    byId("smote-bad").textContent = count;
  });
  const groups = integrated ? [
    {name:"Problem Definition and Dataset Creation", ko:"문제 정의 및 데이터셋 구축", nav:"Problem & Data", short:"문제 정의", pages:["process","product","question","dataset"]},
    {name:"Course-Based Baseline Analysis", ko:"수업에서 배운 방법을 적용한 기준 분석", nav:"Baseline", short:"기준 분석", pages:["cleaning","overview","signals","missing","sampling","smote","models","forest","knn","baseline-limits"]},
    {name:"Developing Alternatives with Generative AI", ko:"생성형 AI를 활용한 대안 개발", nav:"Alternatives", short:"대안 개발", pages:["sensor-ae","image-models"]},
    {name:"Comparison and Final Selection", ko:"비교 및 최종 방법 선정", nav:"Comparison", short:"비교·선정", pages:["common-models","performance","metrics","roc","cutoff-comparison","limits"]},
    {name:"Manufacturing Application Scenario", ko:"제조 현장 활용 시나리오", nav:"Application", short:"현장 활용", pages:["factory"]},
    {name:"Questions and Answers", ko:"질의응답", nav:"Q&A", pages:["qa"]}
  ] : [
    {name:"시작", pages:["process","product","dataset"]},
    {name:"데이터 전처리", pages:["cleaning","overview","missing","signals"]},
    {name:"데이터 학습", pages:["sampling","smote"]},
    {name:"데이터 모델", pages:["models","forest","knn"]},
    {name:"성능평가 및 한계", pages:["performance","metrics","roc","limits"]},
    {name:"Explore Alternatives", short:"대안 탐색", pages:["alternatives","ae-results"]},
    {name:"Comparison & Final Decision", short:"최종 선택", pages:["decision"]},
    {name:"Conclusion & Insights", short:"결론", pages:["conclusion"]}
  ].filter(group => group.pages.every(id => byId(id)));
  const short = {
    question:"분석 질문", "baseline-limits":"기준 분석의 한계", "sensor-ae":"오토인코더", "image-models":"이미지 MLP·CNN",
    "common-models":"여섯 모델 비교", "cutoff-comparison":"이상치·SMOTE", factory:"현장 활용", qa:"질의응답",
    alternatives:"오토인코더", "ae-results":"검출 결과",
    intro:"표지", agenda:"발표 순서", process:"사출성형", product:"제품 소개", dataset:integrated ? "데이터셋 구축" : "자료 가공",
    cleaning:"기본 정리", overview:"이상치", missing:"결측치", signals:"센서 분포",
    sampling:"추출 방식", smote:"샘플링", models:"결정나무", forest:"랜덤포레스트", knn:"KNN",
    performance:integrated ? "센서 540개 실험" : "혼동행렬", metrics:"네 가지 지표", roc:"ROC · AUC", limits:integrated ? "모델 선정" : "한계"
  };
  function pageLink(id, text) {
    const link = document.createElement("a");
    link.href = "#" + id;
    link.textContent = text;
    return link;
  }
  const rail = byId("section-links");
  rail.append(pageLink("intro","표지"),pageLink("agenda","발표 순서"));
  groups.forEach((group, i) => {
    const first = group.pages[0];
    if (group.ko && group.pages.length > 1) {
      const heading = byId(first).querySelector(".kicker");
      const en = document.createElement("span"), ko = document.createElement("span");
      en.lang = "en";
      en.textContent = group.name;
      ko.lang = "ko";
      ko.textContent = group.ko;
      heading.classList.add("chapter-label");
      heading.replaceChildren(en, ko);
    }
    const chapter = document.createElement("div");
    chapter.className = "toc-group";
    const entry = pageLink(first, group.nav || group.short || group.name);
    if (group.ko) {
      entry.lang = "en";
      const translation = document.createElement("small");
      translation.lang = "ko";
      translation.textContent = group.short || group.ko;
      entry.append(translation);
    }
    entry.className = "toc-major";
    entry.title = group.name;
    chapter.append(entry);
    if (group.pages.length > 1) {
      const children = document.createElement("div");
      children.className = "toc-children";
      group.pages.forEach(id => children.append(pageLink(id,short[id])));
      chapter.append(children);
    }
    rail.append(chapter);
    group.element = chapter;

    const indexLink = pageLink(first,"");
    const number = document.createElement("small");
    number.textContent = String(i+1).padStart(2,"0");
    const title = document.createElement("strong");
    title.textContent = group.name;
    indexLink.append(number,title);
    if (group.ko) {
      title.lang = "en";
      const translation = document.createElement("span");
      translation.lang = "ko";
      translation.textContent = group.ko;
      indexLink.append(translation);
    } else if (group.pages.length > 1) {
      const detail = document.createElement("span");
      detail.textContent = group.pages.map(id => short[id]).join(" · ");
      indexLink.append(detail);
    }
    byId("agenda-list").append(indexLink);
  });
  const tocLinks = [...rail.querySelectorAll("a")];
  const treeGrid = document.querySelector(".forest-grid");
  for (let i=0; i<(integrated ? 200 : 100); i++) treeGrid.append(document.createElement("i"));
  document.querySelectorAll("[data-model-score]").forEach(label => {
    const run = window.STUDY.runs.find(r => r.imputer === "linear" && r.sampling === "stratified" &&
      r.smote && r.model === label.dataset.modelScore);
    label.textContent = "선형회귀 대치 · 층화 · SMOTE 적용 시 불량 F1 " + run.f1.toFixed(3)
      + " / 시험 불량 37개 중 " + run.tp + "개 검출";
  });
  document.addEventListener("click", event => {
    const link = event.target.closest("a[href^='#']");
    if (!link || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const target = byId(link.hash.slice(1));
    if (!sections.includes(target)) return;
    event.preventDefault();
    destination = target;
    updateNavigation(target);
    if (location.hash !== "#" + target.id) history.pushState(null, "", "#" + target.id);
    target.scrollIntoView();
  });
  for (const event of ["wheel", "touchmove"]) {
    window.addEventListener(event, () => { destination = null; }, {passive:true});
  }
  window.addEventListener("pointerdown", event => {
    if (event.target === document.documentElement) destination = null;
  });
  window.addEventListener("popstate", () => {
    const target = byId(location.hash.slice(1));
    destination = sections.includes(target) ? target : sections[0];
    updateNavigation(destination);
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
  function currentSection() {
    const threshold = Math.min(180, innerHeight * .28);
    const visible = sections.filter(section => !section.closest("[hidden]"));
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) return visible.at(-1);
    return visible.reduce((last, section) => section.getBoundingClientRect().top <= threshold ? section : last, visible[0]);
  }
  function updateNavigation(active) {
    const index = sections.indexOf(active);
    groups.forEach(group => group.element.classList.toggle("is-current", group.pages.includes(active.id)));
    tocLinks.forEach(link => {
      if (link.hash === "#" + active.id && !(link.classList.contains("toc-major") && link.nextElementSibling)) link.setAttribute("aria-current","location");
      else link.removeAttribute("aria-current");
    });
    const prev = sections[index - 1];
    const next = sections[index + 1];
    byId("prev-page").hidden = !prev;
    if (prev) {
      byId("prev-page").href = "#" + prev.id;
      byId("prev-page").setAttribute("aria-label", "이전 장 · " + prev.dataset.title);
    }
    byId("next-page").hidden = !next;
    if (next) {
      byId("next-page").href = "#" + next.id;
      byId("next-page").setAttribute("aria-label", "다음 장 · " + next.dataset.title);
    }
  }
  window.addEventListener("keydown", event => {
    if (event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest("input, select, button, textarea, [contenteditable=true]")) return;
    if (!["ArrowRight","ArrowLeft"].includes(event.key)) {
      if (["PageDown","PageUp","Home","End","ArrowDown","ArrowUp"," "].includes(event.key)) destination = null;
      return;
    }
    event.preventDefault();
    const index = sections.indexOf(destination || currentSection()) + (event.key === "ArrowRight" ? 1 : -1);
    if (sections[index]) {
      destination = sections[index];
        updateNavigation(destination);
      if (location.hash !== "#" + destination.id) history.pushState(null, "", "#" + destination.id);
      destination.scrollIntoView();
    }
  });
  let pending = false;
  const story = byId("story");
  const shots = [
    {at:0, title:"호퍼에 PP 펠릿 투입", sensor:"Hopper_Temperature"},
    {at:.17, title:"펠릿을 스크루로 이송", sensor:"Max_Screw_RPM"},
    {at:.33, title:"회전하는 스크루에서 가소화", sensor:"Barrel_Temperature_2"},
    {at:.50, title:"용융 수지를 스크루 앞에 계량", sensor:"Plasticizing_Time"},
    {at:.67, title:"스크루 전진 · 노즐에서 사출", sensor:"Max_Injection_Pressure"},
    {at:.83, title:"금형 속 몰딩 형상을 따라 충전", sensor:"Filling_Time"},
    {at:1, title:"냉각 후 앞유리 몰딩 이형", sensor:"Mold_Temperature_3"}
  ];
  const storyStops = [
    ["intro",0], ["process",.17], ["dataset",.33], ["cleaning",.40], ["overview",.50],
    ["missing",.67], ["sampling",.83], ["smote",1]
  ].map(([id, at]) => ({section:byId(id), at}));
  const caption = byId("scene-caption");
  const previews = [...document.querySelectorAll("[data-cycle-preview]")];
  function previewLabel(text, pressed) {
    previews.forEach(button => {
      button.textContent = text;
      button.setAttribute("aria-pressed", String(pressed));
    });
  }
  let shotIndex = -1;
  let previewValue = null;
  let previewFrame = 0;
  let scrollValue = 0;

  function showScene(fraction) {
    window.dispatchEvent(new CustomEvent("scene-progress", {detail:fraction}));
    const index = shots.reduce((last, shot, i) => fraction >= shot.at - .065 ? i : last, 0);
    if (index === shotIndex) return;
    shotIndex = index;
    const shot = shots[index];
    const signal = {...window.PROCESS_SIGNALS[shot.sensor], ...meta.signals?.[shot.sensor]};
    caption.querySelector(".scene-step").textContent = String(index + 1).padStart(2, "0") + " / 07 · 공정 모식도";
    caption.querySelector(".scene-title").textContent = shot.title;
    caption.querySelector(".scene-sensor").textContent = signal.label + " 중앙값 · 양품 " + signal.good.median
      + " / 불량 " + signal.fail.median + " " + signal.unit;
    caption.title = "이상치 처리 후 센서 관측값 기준 · 양품 " + signal.good.n + "개, 불량 " + signal.fail.n + "개";
  }
  function resetPreview() {
    cancelAnimationFrame(previewFrame);
    previewFrame = 0;
    previewValue = null;
    previewLabel(motion ? "공정 연속 재생" : "공정 한 단계 보기", false);
  }
  function playCycle() {
    if (!motion) {
      previewValue = shots[(shotIndex + 1) % shots.length].at;
      showScene(previewValue);
      return;
    }
    if (previewFrame) {
      resetPreview();
      showScene(scrollValue);
      return;
    }
    previewLabel("재생 종료", true);
    let elapsed = 0, previous = null;
    function tick(now) {
      if (previous !== null) elapsed += Math.min(now - previous, 100);
      previous = now;
      const beat = elapsed / 2800;
      const index = Math.min(shots.length - 1, Math.floor(beat));
      const t = Math.min(1, Math.max(0, (beat - index - .25) / .75));
      const next = shots[Math.min(shots.length - 1, index + 1)];
      previewValue = shots[index].at + (next.at - shots[index].at) * t * t * (3 - 2 * t);
      showScene(previewValue);
      if (beat < shots.length) previewFrame = requestAnimationFrame(tick);
      else {
        previewFrame = 0;
        previewLabel("공정 다시 재생", false);
      }
    }
    previewFrame = requestAnimationFrame(tick);
  }
  previews.forEach(button => button.addEventListener("click", playCycle));
  window.addEventListener("scene-motion", () => {
    const held = previewValue;
    resetPreview();
    previewValue = held;
    showScene(held ?? scrollValue);
  });
  setMotion(motion);

  function processPosition() {
    const origin = document.querySelector(".mast").getBoundingClientRect().bottom;
    for (let i = 1; i < storyStops.length; i++) {
      const next = storyStops[i], to = next.section.getBoundingClientRect().top;
      if (to > origin) {
        const prev = storyStops[i - 1], from = prev.section.getBoundingClientRect().top;
        const t = Math.max(0, Math.min(1, (origin - from) / Math.max(1, to - from)));
        return prev.at + (next.at - prev.at) * t;
      }
    }
    return 1;
  }
  const bestRun = study.runs.reduce((best, r) => r.f1 > best.f1 ? r : best);
  if (integrated) {
    byId("total-fail").textContent = bestRun.tp + bestRun.fn;
    byId("caught").textContent = bestRun.tp;
    byId("hits").textContent = bestRun.tp + "개";
    byId("misses").textContent = bestRun.fn + "개";
    byId("reference-f1").textContent = bestRun.f1.toFixed(3);
    byId("reference-condition").textContent = bestRun.impute + " 대체 · 층화추출 · SMOTE " + bestRun.smote + " · " + bestRun.model
      + " 조합의 결과다. 시험 양품 " + (bestRun.tn + bestRun.fp) + "개 중 " + bestRun.fp + "개에도 불량 경보가 발생했다.";
  }
  const dots = document.querySelector(".detection-dots");
  for (let i = 0; i < bestRun.tp + bestRun.fn; i++) {
    const dot = document.createElement("i");
    dot.className = i < bestRun.tp ? "found" : "missed";
    dot.style.setProperty("--delay", (i * 16) + "ms");
    dots.append(dot);
  }
  const reveal = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("on-screen");
        reveal.unobserve(entry.target);
      }
    });
  }, {threshold:.25});
  reveal.observe(dots);

  function updateScroll() {
    pending = false;
    const y = window.scrollY;
    const full = document.documentElement.scrollHeight - innerHeight;
    document.documentElement.style.setProperty("--progress", full > 0 ? y / full : 0);
    const newValue = processPosition();
    if (previewValue !== null && Math.abs(scrollValue - newValue) > .0002) resetPreview();
    scrollValue = newValue;
    if (previewValue === null) showScene(scrollValue);
    const visible = currentSection();
    story.toggleAttribute("data-past-cover", visible.id !== "intro");
    if (visible === destination) destination = null;
    updateNavigation(destination || visible);
  }
  function scheduleScroll() {
    if (!pending) { pending = true; requestAnimationFrame(updateScroll); }
  }
  window.addEventListener("scroll", scheduleScroll, {passive:true});
  window.addEventListener("resize", scheduleScroll);
  function followLegacyAppendix() {
    const target = {"#extra-1":"alternatives","#extra-2":"decision","#extra-3":"conclusion"}[location.hash];
    const archiveTarget = target || location.hash.slice(1);
    if (integrated && ["alternatives","ae-results","decision","conclusion"].includes(archiveTarget)) {
      location.replace("v6.html#" + archiveTarget);
      return;
    }
    if (target) {
      history.replaceState(null,"","#"+target);
      byId(target).scrollIntoView();
    }
  }
  window.addEventListener("hashchange", followLegacyAppendix);
  followLegacyAppendix();
  updateScroll();
})();
