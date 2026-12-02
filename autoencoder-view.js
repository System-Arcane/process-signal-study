(() => {
  "use strict";
  const study = window.AE_STUDY;
  const byId = id => document.getElementById(id);
  const number = n => Number(n.toPrecision(3)).toLocaleString("ko-KR",{maximumSignificantDigits:3});
  const svgNS = "http://www.w3.org/2000/svg";
  function svgElement(tag, attributes, content) {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function renderNetwork(mode) {
    const sizes = study.architecture;
    const mid = Math.floor(sizes.length / 2);
    const svg = svgElement("svg", {viewBox:"0 0 480 172", role:"img",
      "aria-label":"오토인코더 층별 차원 " + sizes.join(" → ")});
    const layerLabels = [mode === "fit" ? "잡음 입력" : "시험 입력","인코더","잠재공간","디코더","복원값"];
    const width = 396 / (sizes.length - 1);
    const halfHeight = size => 46 * Math.sqrt(size / sizes[0]);
    svg.append(svgElement("line",{x1:42,x2:438,y1:79,y2:79,stroke:"#81908e","stroke-dasharray":"2 4"}));
    sizes.forEach((size, i) => {
      const h = halfHeight(size), x = 42 + i * width;
      if (i < sizes.length - 1) {
        const next = halfHeight(sizes[i+1]);
        svg.append(svgElement("polygon",{points:[(x+7)+","+(79-h), (x+width-7)+","+(79-next),
          (x+width-7)+","+(79+next), (x+7)+","+(79+h)].join(" "),fill:i<mid?"#e4eae8":"#f6e4d6"}));
      }
      svg.append(svgElement("rect",{x:x-6,y:79-h,width:12,height:2*h,rx:4,
        fill:i===mid?"#bc5423":i<mid?"#506c79":"#945435"}));
      svg.append(svgElement("text",{x,y:147,"text-anchor":"middle",class:"ae-node-label"},layerLabels[i]));
      svg.append(svgElement("text",{x,y:166,"text-anchor":"middle",class:"ae-dimension"},size+"차원"));
    });
    byId("ae-network").replaceChildren(svg);
    byId("ae-explanation").textContent = mode === "fit"
      ? "양품 학습 행에만 잡음을 더한다. 복원값이 잡음을 넣기 전의 센서값에 가까워지도록 가중치를 조정한다."
      : "시험 행은 잡음을 더하지 않고 복원한다. 표준화한 센서별 입력과 복원값의 차이를 제곱해 평균한 값(MSE)이 임계값을 초과하면 불량으로 판정한다.";
    document.querySelectorAll("[data-ae-mode]").forEach(button =>
      button.setAttribute("aria-pressed",button.dataset.aeMode === mode));
  }
  document.querySelectorAll("[data-ae-mode]").forEach(button =>
    button.addEventListener("click",() => renderNetwork(button.dataset.aeMode)));
  renderNetwork("fit");
  const counts = study.counts;
  byId("ae-fit-note").textContent = "층화 학습 표본 중 양품 " + (counts.trainNormal+counts.calibrationNormal)
    + "개를 모델 학습 " + counts.trainNormal + "개와 임계값 보정 " + counts.calibrationNormal + "개로 나눴다. "
    + "학습용 양품만으로 결정나무 결측치 대치와 표준화를 수행하고, 값이 거의 일정한 변수 "
    + study.excludedFeatures.length + "개를 제외했다.";

  function renderHistogram() {
    const {edges,good,fail,scale} = study.histogram;
    const {testGood,testFail} = counts;
    const axis = scale === "log" ? Math.log10 : value => value;
    const w=472, left=42, right=459, top=10, bottom=178;
    const x=value => left+(axis(value)-axis(edges[0]))/(axis(edges.at(-1))-axis(edges[0]))*(right-left);
    const upper=Math.max(10,Math.ceil(Math.max(...good.map(v=>v/testGood*100),...fail.map(v=>v/testFail*100))/10)*10);
    const y=pct => bottom-pct/upper*(bottom-top);
    const svg=svgElement("svg",{viewBox:"0 0 "+w+" 230",role:"img","aria-label":"양품과 불량의 제품별 복원오차 분포. 임계값 "+number(study.threshold)});
    for(const rate of [0, upper/2, upper]) {
      svg.append(svgElement("line",{x1:left,x2:right,y1:y(rate),y2:y(rate),stroke:"#d6d9d2"}));
      svg.append(svgElement("text",{x:left-5,y:y(rate)+4,"text-anchor":"end"},rate+"%"));
    }
    for(let i=0; i<good.length; i++) {
      const a=x(edges[i]), b=x(edges[i+1]), stride=(b-a)/2;
      const group=svgElement("g",{});
      group.append(svgElement("title",{},number(edges[i])+"–"+number(edges[i+1])+" MSE · 양품 "+good[i]+"개, 불량 "+fail[i]+"개"));
      [[good[i]/testGood,"#849ba3"],[fail[i]/testFail,"#c75c24"]].forEach(([rate,colour],series) => {
        group.append(svgElement("rect",{x:a+stride*series+.4,y:y(rate*100),
          width:Math.max(0,stride-.8),height:bottom-y(rate*100),fill:colour}));
      });
      svg.append(group);
    }
    const at=x(study.threshold);
    svg.append(svgElement("line",{x1:at,x2:at,y1:top,y2:bottom,stroke:"#302c2b","stroke-width":2,"stroke-dasharray":"4 3"}));
    for(const i of [0,Math.floor(good.length/2),good.length]) {
      svg.append(svgElement("text",{x:x(edges[i]),y:bottom+18,
        "text-anchor":i===0?"start":i===good.length?"end":"middle"},number(edges[i])));
    }
    svg.append(svgElement("text",{x:(left+right)/2,y:bottom+43,"text-anchor":"middle"},
      "제품별 복원오차(MSE)" + (scale==="log"?" · 로그 눈금":"")));
    byId("ae-histogram").replaceChildren(svg);
  }
  renderHistogram();
  byId("ae-cutoff").textContent = "점선은 학습에 쓰지 않은 양품 " + counts.calibrationNormal
    + "개의 복원오차에서 정한 " + Math.round(study.quantile*100) + "백분위 임계값(" + study.threshold.toFixed(4)
    + ")이다. 막대는 각 집단 안에서 해당 구간에 속한 비율이다.";
  for(const [key, count] of Object.entries(study.confusion)) byId("ae-"+key).textContent=count;
  const m=study.metrics;
  byId("ae-scores").innerHTML=[["정밀도",m.precision],["재현율",m.recall],["불량 F1",m.f1],["ROC-AUC",m.auc]]
    .map(([name,value])=>"<div><span>"+name+"</span><b>"+value.toFixed(3)+"</b></div>").join("");
  byId("ae-summary").textContent="실제 불량 "+counts.testFail+"개 중 "+study.confusion.tp+"개를 검출하고 "+study.confusion.fn
    +"개를 놓쳤다. 양품 "+counts.testGood+"개 중 불량으로 잘못 판정한 제품은 "+study.confusion.fp+"개다.";
  byId("ae-comparison").textContent = "복원오차 중앙값은 양품 " + number(study.scoreMedians.good)
    + ", 불량 " + number(study.scoreMedians.fail) + "이었다. AUC는 오차가 큰 순서로 불량을 얼마나 잘 구분하는지 평가한다. F1은 선택한 임계값에서의 검출 성능을 나타낸다.";
})();
