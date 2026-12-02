(() => {
  "use strict";

  // 각 설명은 같은 추출 방식·분류 모델의 SMOTE 적용 전후를 비교한다.
  const explanations = {
    tree: {
      random: (r, p) => r.smote
        ? `SMOTE를 적용하니 불량을 ${r.tp - p.tp}건 더 잡았고 양품 오경보도 ${r.fp - p.fp}건 늘었다. 재현율은 올랐지만, 불량 경보 ${r.tp + r.fp}건 중 실제 불량은 ${r.tp}건이어서 정밀도는 낮아졌다.`
        : `놓친 불량과 양품 오경보가 각각 ${r.fn}건으로 같아서 정밀도와 재현율이 모두 ${(r.recall * 100).toFixed(1)}%다. SMOTE 적용 때보다 오경보는 ${p.fp - r.fp}건 적고 불량도 ${p.tp - r.tp}건 덜 잡았다.`,
      systematic: (r, p) => r.smote
        ? `SMOTE 미적용 때보다 불량을 ${p.tp - r.tp}건 덜 잡고 양품 오경보는 ${r.fp - p.fp}건 더 냈다. 이 조합에서는 재현율·정밀도·F1이 모두 낮아졌다.`
        : `불량을 ${r.tp}건 잡고 오경보를 ${r.fp}건 내서 결정나무 분류 6개 조합 중 F1이 가장 높았다. 같은 표본에 SMOTE를 적용했을 때보다 검출은 ${r.tp - p.tp}건 많고 오경보는 ${p.fp - r.fp}건 적었다.`,
      stratified: (r, p) => r.smote
        ? `SMOTE를 적용해 불량 검출은 ${p.tp}건에서 ${r.tp}건으로, 양품 오경보는 ${p.fp}건에서 ${r.fp}건으로 늘었다. 불량 ${r.tp + r.fn}건 중 ${r.fn}건을 여전히 놓쳐 재현율이 절반에 못 미쳤다.`
        : `잡은 불량(${r.tp}건)보다 놓친 불량(${r.fn}건)이 많아 결정나무 분류 6개 조합 중 F1이 가장 낮았다. 여기에 SMOTE를 적용해도 추가로 잡은 불량은 ${p.tp - r.tp}건이었다.`
    },
    forest: {
      random: (r, p) => r.smote
        ? `SMOTE 미적용 때와 같이 불량을 ${r.tp}건 잡으면서 오경보를 ${p.fp}건에서 ${r.fp}건으로 줄여 정밀도가 올랐다. 판정 기준을 바꿔 가며 측정한 AUC도 18개 조합 중 가장 높았다.`
        : `불량 ${r.tp + r.fn}건 중 ${r.tp}건을 잡고 양품 ${r.tn + r.fp}건 중 ${r.fp}건에 경보를 냈다. SMOTE 적용 때와 검출 건수는 같지만 오경보가 ${r.fp - p.fp}건 더 있어 정밀도가 조금 낮았다.`,
      systematic: (r, p) => r.smote
        ? `SMOTE 미적용 때보다 불량을 ${r.tp - p.tp}건 더 잡고 오경보도 ${r.fp - p.fp}건 더 냈다. 전체 정답 수는 같았지만, 불량 검출 ${r.tp}건과 양품 오경보 ${r.fp}건을 기록해 18개 조합 중 불량 F1이 가장 높았다.`
        : `경보 ${r.tp + r.fp}건 중 ${r.tp}건이 실제 불량으로, 18개 조합 중 정밀도가 공동 1위였다. SMOTE를 적용하면 놓친 불량은 ${p.fn}건으로 줄지만 오경보가 ${r.fp}건에서 ${p.fp}건으로 늘었다.`,
      stratified: (r, p) => r.smote
        ? `SMOTE 미적용 때보다 오경보가 ${r.fp - p.fp}건 늘었지만 놓친 불량은 ${p.fn}건에서 ${r.fn}건으로 줄었다. 재현율이 오른 덕분에 불량 F1도 ${p.f1.toFixed(3)}에서 ${r.f1.toFixed(3)}으로 올랐다.`
        : `오경보는 ${r.fp}건이었지만 불량 ${r.fn}건을 놓쳐 SMOTE 미적용 랜덤포레스트 세 조합 중 재현율이 가장 낮았다. 같은 층화 표본에 SMOTE를 적용했을 때는 불량을 ${p.tp - r.tp}건 더 잡았다.`
    },
    knn: {
      random: (r, p) => r.smote
        ? `SMOTE 적용 후 잡은 불량은 ${p.tp}건에서 ${r.tp}건으로 늘었지만, 양품 오경보도 ${p.fp}건에서 ${r.fp}건으로 늘었다. 불량 경보 중 실제 불량의 비율인 정밀도는 ${(r.precision * 100).toFixed(1)}%로 낮아졌다.`
        : `KNN이 경보를 낸 제품은 ${r.tp + r.fp}건뿐이었고 그중 ${r.tp}건이 실제 불량이었다. SMOTE 적용 때보다 양품 오경보는 ${p.fp - r.fp}건 적지만 불량도 ${p.tp - r.tp}건 덜 잡아 재현율이 낮았다.`,
      systematic: (r, p) => r.smote
        ? `SMOTE 적용 후 불량 검출이 ${p.tp}건에서 ${r.tp}건으로 늘어 18개 조합 중 재현율이 가장 높았다. 양품 오경보도 ${p.fp}건에서 ${r.fp}건으로 늘어 불량 경보의 절반 이상이 오경보였다.`
        : `불량 ${r.tp + r.fn}건 중 ${r.tp}건만 잡아 18개 조합 중 재현율이 가장 낮았다. 같은 계통 표본에 SMOTE를 적용하면 불량을 ${p.tp - r.tp}건 더 잡지만 양품 오경보도 ${p.fp - r.fp}건 늘었다.`,
      stratified: (r, p) => r.smote
        ? `SMOTE 적용 후 불량을 ${r.tp - p.tp}건 더 잡고 양품에는 ${r.fp - p.fp}건의 경보를 더 냈다. SMOTE를 적용한 KNN 세 조합 가운데 검출 건수와 오경보 건수가 모두 가장 적었다.`
        : `SMOTE 미적용 KNN 세 조합 중 불량을 가장 많이 잡았지만, 검출은 ${r.tp}건이고 미검출은 ${r.fn}건이었다. SMOTE를 적용했을 때보다 오경보는 ${p.fp - r.fp}건 적고 검출도 ${p.tp - r.tp}건 적었다.`
    }
  };

  window.explainTreeRun = (run, allTreeRuns) => {
    const peer = allTreeRuns.find(r => r.imputer === run.imputer && r.model === run.model
      && r.sampling === run.sampling && r.smote !== run.smote);
    return explanations[run.model][run.sampling](run, peer);
  };
})();
