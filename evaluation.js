(() => {
  'use strict';

  const root = document.getElementById('evaluation');
  if (!root) return;
  const runs = window.STUDY?.runs;
  if (!Array.isArray(runs) || !runs.length) {
    root.textContent = '실험 결과를 불러올 수 없습니다.';
    return;
  }

  const imputers = {
    mean: '대표값(평균)', median: '중앙값', linear: '선형회귀', tree: '결정나무', knn: 'KNN'
  };
  const samplings = { random: '단순임의', systematic: '계통', stratified: '층화' };
  const models = { tree: '결정나무', forest: '랜덤포레스트', knn: 'KNN' };
  const metrics = {
    f1: '불량 F1', recall: '불량 재현율', precision: '불량 정밀도', accuracy: '정확도', auc: 'ROC-AUC'
  };
  const treeRuns = runs.filter(r => r.imputer === 'tree');
  let current = treeRuns.reduce((best, r) => r.f1 > best.f1 ? r : best);
  let metric = 'f1';
  const describe = r => [samplings[r.sampling] + '추출', r.smote ? 'SMOTE 적용' : 'SMOTE 미적용'].join(' · ');

  root.innerHTML = `
    <div class="ev-toolbar">
      <div class="ev-method">
        <span class="ev-eyeline" id="ev-imputer-label">결측치 처리</span>
        <div class="ev-tabs" role="group" aria-labelledby="ev-imputer-label">
          ${Object.entries(imputers).map(([key, name]) => `<button type="button" data-imp="${key}">${name}</button>`).join('')}
        </div>
      </div>
      <label class="ev-metric"><span class="ev-eyeline">비교 지표</span>
        <select aria-label="비교 지표">${Object.entries(metrics).map(([key, name]) => `<option value="${key}">${name}</option>`).join('')}</select>
      </label>
    </div>
    <div class="ev-layout">
      <div class="ev-overview">
        <div class="ev-panel-title"><h3>실험 비교</h3><span class="ev-key">낮음 <i></i> 높음</span></div>
        <table class="ev-heat"><caption class="ev-sr">결측치 처리 방식별 분류 성능. 점수를 누르면 해당 실험의 상세 결과를 봅니다.</caption>
          <thead><tr><th scope="col">추출</th><th scope="col">SMOTE</th>${Object.values(models).map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
          ${Object.entries(samplings).map(([sampling, name]) => `<tbody>${[false, true].map((smote, i) => `<tr>
            ${i === 0 ? `<th class="ev-rowgroup" scope="rowgroup" rowspan="2">${name}</th>` : ''}
            <th class="ev-rowlabel" scope="row">${smote ? '적용' : '미적용'}</th>
            ${Object.keys(models).map(model => `<td><button type="button" class="ev-cell" data-sampling="${sampling}" data-smote="${smote}" data-model="${model}"></button></td>`).join('')}
          </tr>`).join('')}</tbody>`).join('')}
        </table>
        <div class="ev-compare"></div>
      </div>
      <div class="ev-detail"></div>
    </div>
    <span class="ev-sr ev-announcement" role="status"></span>`;

  const detail = root.querySelector('.ev-detail');
  const compare = root.querySelector('.ev-compare');
  const cells = Array.from(root.querySelectorAll('.ev-cell'));
  const buttons = Array.from(root.querySelectorAll('[data-imp]'));
  const score = x => Number(x).toFixed(3);

  function render() {
    const group = runs.filter(r => r.imputer === current.imputer);
    // A fixed color scale preserves the interpretation across conditions.
    const shade = value => {
      const t = Math.min(1, Math.max(0, value));
      const channel = (start, end) => Math.round(start + (end - start) * t);
      return `rgb(${channel(255, 147)}, ${channel(247, 54)}, ${channel(233, 25)})`;
    };

    buttons.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.imp === current.imputer)));
    for (const cell of cells) {
      const r = group.find(item => item.model === cell.dataset.model && item.sampling === cell.dataset.sampling && item.smote === (cell.dataset.smote === 'true'));
      cell.textContent = score(r[metric]);
      cell.setAttribute('aria-pressed', String(r === current));
      cell.setAttribute('aria-label', `${describe(r)}, ${models[r.model]}, ${metrics[metric]} ${score(r[metric])}`);
      cell.style.backgroundColor = shade(r[metric]);
      cell.style.color = r[metric] >= 0.77 ? '#fff' : '#090909';
    }
    const { tn, fp, fn, tp } = current;
    detail.innerHTML = `
      <div class="ev-detail-head">
        <div><span class="ev-eyeline">${imputers[current.imputer]} 대치</span><h3>${models[current.model]}</h3><p>${describe(current)}</p></div>
        <div class="ev-main-score"><span>${metrics[metric]}</span><strong>${score(current[metric])}</strong></div>
      </div>
      <div class="ev-detail-body">
        <table class="ev-confusion"><caption>혼동행렬 <span>시험 제품 ${tn+fp+fn+tp}건</span></caption>
          <thead><tr><td></td><th scope="col">예측 양품</th><th scope="col">예측 불량</th></tr></thead>
          <tbody>
            <tr><th scope="row">실제 양품</th><td>${tn}</td><td>${fp}</td></tr>
            <tr><th scope="row">실제 불량</th><td class="ev-missed">${fn}</td><td class="ev-found">${tp}</td></tr>
          </tbody>
        </table>
        <div class="ev-metrics">${Object.entries(metrics).filter(([key]) => key !== metric).map(([key,name]) => `<div><span>${name}</span><strong>${score(current[key])}</strong></div>`).join('')}</div>
      </div>
      <p class="ev-verdict">공정 신호로 불량을 예측한 제품은 <b>${tp+fp}개</b>. 그중 외관검사에서도 불량으로 확인된 제품은 <b>${tp}개</b>다.</p>`;
    if (current.imputer === 'tree') {
      const reason = document.createElement('p');
      reason.className = 'ev-reason';
      reason.textContent = window.explainTreeRun(current, treeRuns);
      const link = document.createElement('a');
      link.className = 'text-link';
      link.href = '#decision';
      link.textContent = '이 조합의 ROC 확인 · 모델 선택하기 ↗';
      link.addEventListener('click', () => window.dispatchEvent(new CustomEvent('select-tree-decision', {detail:current})));
      detail.append(reason, link);
    }

    const pair = group.filter(r => r.sampling === current.sampling && r.model === current.model);
    const before = pair.find(r => !r.smote)[metric];
    const after = pair.find(r => r.smote)[metric];
    const delta = after - before;
    compare.innerHTML = `
      <div class="ev-delta-label"><span>SMOTE 적용 전후</span><strong>${metrics[metric]} ${delta > 0 ? '+' : ''}${score(delta)}</strong></div>
      <div class="ev-traces">${[['미적용', before], ['적용', after]].map(([name,value]) => `<div>
        <span>${name}</span><i><b style="width:${value * 100}%"></b></i><strong>${score(value)}</strong>
      </div>`).join('')}</div>`;
    root.querySelector('.ev-announcement').textContent = `${imputers[current.imputer]} 대치, ${describe(current)}, ${models[current.model]}, ${metrics[metric]} ${score(current[metric])}`;
    document.getElementById('metric-condition').textContent =
      [imputers[current.imputer] + ' 대치', describe(current), models[current.model]].join(' · ');
    const cards = [
      ['정확도', current.accuracy, '전체 제품 중 정답 비율', `(${tn} + ${tp}) / ${tn+fp+fn+tp}`],
      ['불량 정밀도', current.precision, '불량 예측 중 실제 불량 비율', `${tp} / (${tp} + ${fp})`],
      ['불량 재현율', current.recall, '실제 불량 중 검출한 비율', `${tp} / (${tp} + ${fn})`],
      ['불량 F1', current.f1, '정밀도와 재현율의 조화평균', `2 × ${tp} / (2 × ${tp} + ${fp} + ${fn})`]
    ];
    document.getElementById('scorecards').innerHTML = cards.map(([label,value,meaning,formula]) =>
      `<article><h3>${label}</h3><strong>${score(value)}</strong><p>${meaning}</p><small>${formula}</small></article>`).join('');
    window.mountRocChart(document.getElementById('roc-view'), current);
  }

  root.querySelector('.ev-tabs').addEventListener('click', event => {
    const key = event.target.closest('[data-imp]')?.dataset.imp;
    if (!key) return;
    current = runs.find(r => r.imputer === key && r.sampling === current.sampling && r.model === current.model && r.smote === current.smote);
    render();
  });
  root.querySelector('.ev-heat').addEventListener('click', event => {
    const cell = event.target.closest('.ev-cell');
    if (!cell) return;
    current = runs.find(r => r.imputer === current.imputer && r.model === cell.dataset.model && r.sampling === cell.dataset.sampling && r.smote === (cell.dataset.smote === 'true'));
    render();
  });
  root.querySelector('select').addEventListener('change', event => {
    metric = event.target.value;
    render();
  });
  window.addEventListener('select-run', event => {
    if (runs.includes(event.detail)) {
      current = event.detail;
      render();
    }
  });
  render();
})();
