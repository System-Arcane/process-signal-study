"use strict";

function setupRerun(published, displayRows) {
  const get = id => document.getElementById(id);
  const input = get("rerun-file");
  const mode = get("rerun-mode");
  const runButton = get("rerun-start");
  const cancelButton = get("rerun-cancel");
  const restore = get("restore-published");
  const progress = get("rerun-progress");
  const status = get("rerun-status");
  const source = get("dataset-source");
  const summary = get("dataset-summary");
  const sourcePublished = source.textContent;
  const summaryPublished = summary.textContent;
  const storageKey = "process-signal-study.rerun.v15.round2.20261208";
  let worker = null;

  function setRunning(running) {
    input.disabled = running;
    mode.disabled = running;
    runButton.disabled = running || !input.files.length;
    cancelButton.hidden = !running;
    restore.disabled = running;
    progress.hidden = !running;
    if (running) progress.removeAttribute("value");
  }

  function finish(message) {
    worker?.terminate();
    worker = null;
    setRunning(false);
    status.textContent = message;
  }

  function showRun(record) {
    const {name, time, rows, inputRows, uniqueRows, features} = record;
    if (!Array.isArray(rows) || rows.length !== 540 || !Number.isInteger(uniqueRows)) {
      throw new Error("540개 실험 결과를 확인하지 못했습니다.");
    }
    displayRows(rows, false);
    window.showAdminOrigins?.(rows);
    const isEvaluation = record.mode === "pc-evaluation";
    source.textContent = name + (isEvaluation ? " · PC 시험 예측 재평가 · " : " · 브라우저 재학습 · ") + new Date(time).toLocaleString("ko-KR");
    summary.textContent = "입력 " + inputRows + "행에서 중복 ID " + (inputRows - uniqueRows) +
      "행을 제외했습니다. 고유 제품 " + uniqueRows + "개, 공정 변수 " + features + "개를 사용했습니다.";
    get("rerun-method").hidden = isEvaluation;
    restore.hidden = !published.length;
  }

  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      showRun(JSON.parse(saved));
      status.textContent = "이 브라우저에 저장한 최근 분석 결과를 표시합니다.";
    }
  } catch {
    status.textContent = "이 브라우저의 저장 결과를 불러오지 못했습니다.";
  }
  input.addEventListener("change", () => setRunning(false));
  setRunning(false);
  cancelButton.addEventListener("click", () => finish("실행을 취소했습니다."));
  restore.addEventListener("click", () => {
    displayRows(published, true);
    window.showAdminOrigins?.(null);
    source.textContent = sourcePublished;
    summary.textContent = summaryPublished;
    get("rerun-method").hidden = true;
    restore.hidden = true;
    try {
      localStorage.removeItem(storageKey);
      status.textContent = "게시 결과를 표시합니다.";
    } catch {
      status.textContent = "현재 탭에 게시 결과를 표시합니다.";
    }
  });

  get("rerun-form").addEventListener("submit", async event => {
    event.preventDefault();
    const file = input.files[0];
    const runMode = mode.value;
    if (worker || !file) return;
    let current;
    try {
      current = new Worker("./admin-worker.js?v=v15-round2");
      worker = current;
      setRunning(true);
      status.textContent = "CSV를 읽고 있습니다.";
      current.onerror = () => {
        if (worker === current) finish("분석 실행 환경을 열지 못했습니다. 연결을 확인하고 다시 실행하세요.");
      };
      current.onmessage = ({data}) => {
        if (worker !== current) return;
        if (data.type === "status") status.textContent = data.message;
        if (data.type === "progress") {
          progress.max = data.total;
          progress.value = data.done;
          status.textContent = "실험 " + data.done + " / " + data.total + "건 완료";
        }
        if (data.type === "error") finish("분석 실패 · " + data.message);
        if (data.type === "result") {
          try {
            const record = {...data.data, name:file.name, time:new Date().toISOString()};
            showRun(record);
            let message = "540개 실험 완료 · 이 브라우저에 결과를 저장했습니다.";
            try {
              localStorage.setItem(storageKey, JSON.stringify(record));
            } catch {
              message = "540개 실험 완료 · 브라우저 저장 공간을 사용할 수 없어 이 탭에만 표시합니다.";
            }
            finish(message);
          } catch (error) {
            finish("결과 표시 실패 · " + error.message);
          }
        }
      };
      const buffer = await file.arrayBuffer();
      if (worker === current) current.postMessage({buffer, mode:runMode}, [buffer]);
    } catch (error) {
      if (worker === current || !current) finish("분석을 시작하지 못했습니다. " + error.message);
    }
  });
}
