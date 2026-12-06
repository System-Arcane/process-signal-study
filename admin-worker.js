"use strict";

// The Pyodide release locks pandas 2.3.3, scipy 1.14.1 and scikit-learn 1.7.0.
const runtimeURL = "https://cdn.jsdelivr.net/pyodide/v0.29.4/full/";
const imblearnWheel = "https://files.pythonhosted.org/packages/65/60/103dc71019ec2fa987f42f9dbe88641a74edc57f8499fac8896955b66065/imbalanced_learn-0.14.0-py3-none-any.whl";
const status = message => self.postMessage({ type: "status", message });

let runtime;
let busy = false;

async function prepareRuntime() {
  status("브라우저용 Python을 불러오고 있습니다.");
  importScripts(runtimeURL + "pyodide.js");
  const py = await loadPyodide({ indexURL: runtimeURL });
  status("pandas와 모델 학습 패키지를 불러오고 있습니다.");
  await py.loadPackage(["pandas", "scikit-learn", "packaging"]);
  await py.loadPackage(imblearnWheel);
  const script = await fetch("./admin-analysis.py?v=knn8");
  if (!script.ok) throw new Error("분석 코드를 불러올 수 없습니다.");
  status("분석 코드를 준비하고 있습니다.");
  await py.runPythonAsync(await script.text());
  py.globals.set("report_progress", (done, total) => {
    self.postMessage({ type: "progress", done, total });
  });
  return py;
}

self.onmessage = async ({ data }) => {
  if (busy) return;
  busy = true;
  try {
    if (!(data?.buffer instanceof ArrayBuffer) || !data.buffer.byteLength) {
      throw new Error("내용이 있는 CSV 파일을 선택하세요.");
    }
    if (!runtime) {
      try {
        runtime = await prepareRuntime();
      } catch (err) {
        console.error("학습 환경 준비 실패", err);
        throw new Error("브라우저 학습 환경을 준비할 수 없습니다. 네트워크 연결을 확인하고 다시 시도하세요.");
      }
    }
    runtime.FS.writeFile("/input.csv", new Uint8Array(data.buffer));
    status("데이터를 정리하고 모델을 학습하고 있습니다.");
    try {
      const result = await runtime.runPythonAsync(
        "from pathlib import Path\nrun_analysis(Path('/input.csv').read_bytes(), report_progress)"
      );
      self.postMessage({ type: "result", data: JSON.parse(result) });
    } finally {
      runtime.FS.unlink("/input.csv");
    }
  } catch (err) {
    // Python exception messages follow their traceback on the last line.
    const lastLine = String(err.message || err).trim().split("\n").pop();
    const message = lastLine.replace(/^(?:[\w.]*Error|Exception):\s*/, "").slice(0, 260);
    self.postMessage({ type: "error", message: message || "학습 중 오류가 발생했습니다." });
  } finally {
    busy = false;
  }
};
