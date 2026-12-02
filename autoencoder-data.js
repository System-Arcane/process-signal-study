window.AE_STUDY = {
  "architecture": [
    26,
    16,
    10,
    16,
    26
  ],
  "counts": {
    "trainNormal": 252,
    "calibrationNormal": 64,
    "testGood": 170,
    "testFail": 37
  },
  "seed": 42,
  "epochs": 200,
  "noiseStd": 0.1,
  "noise": "Gaussian",
  "optimizer": "Adam",
  "batchSize": 32,
  "learningRate": 0.001,
  "imputer": "결정나무 회귀",
  "scaler": "정상 학습 표본 평균·표준편차",
  "excludedFeatures": [
    "Switch_Over_Position",
    "Clamp_Open_Position",
    "scn_vp_fill_set_pct"
  ],
  "trainingPopulation": "층화추출 학습 표본의 정상 제품",
  "score": "표준화한 입력과 복원값의 변수별 제곱오차 평균(MSE)",
  "threshold": 1.734560509997653,
  "quantile": 0.95,
  "thresholdRule": "독립 정상 보정 표본 MSE의 95백분위수 초과",
  "calibrationAlarms": 4,
  "confusion": {
    "tn": 161,
    "fp": 9,
    "fn": 37,
    "tp": 0
  },
  "metrics": {
    "accuracy": 0.7777777777777778,
    "precision": 0.0,
    "recall": 0.0,
    "f1": 0.0,
    "auc": 0.8352941176470589
  },
  "histogram": {
    "edges": [
      0.01,
      0.027825594022071243,
      0.0774263682681127,
      0.21544346900318834,
      0.5994842503189409,
      1.6681005372000592,
      4.6415888336127775,
      12.915496650148826,
      35.93813663804626,
      100.0,
      278.2559402207126,
      774.2636826811262,
      2154.4346900318824,
      5994.8425031894085,
      16681.005372000556,
      46415.888336127726,
      129154.96650148826,
      359381.36638046254,
      1000000.0
    ],
    "good": [
      0,
      2,
      58,
      94,
      7,
      4,
      0,
      1,
      0,
      0,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      2
    ],
    "fail": [
      0,
      0,
      2,
      11,
      24,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0
    ],
    "scale": "log"
  },
  "scoreMedians": {
    "good": 0.2847688055817592,
    "fail": 0.8570849948190423
  }
};
