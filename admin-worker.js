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
  const script = await fetch("./admin-analysis.py?v=v15-round2");
  if (!script.ok) throw new Error("분석 코드를 불러올 수 없습니다.");
  status("분석 코드를 준비하고 있습니다.");
  await py.runPythonAsync(await script.text());
  let originReference = null;
  try {
    const origins = await fetch("./admin-origins.json?v=v15-round2");
    if (!origins.ok) throw new Error("HTTP " + origins.status);
    originReference = await origins.json();
  } catch (error) {
    console.warn("기존·보강 제품의 출처 자료를 불러올 수 없습니다.", error);
  }
  py.globals.set("origin_reference_json", JSON.stringify(originReference));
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
    try {
      let expression;
      if (data.mode === "pc-evaluation") {
        status("PC 학습 모델의 제품별 시험 예측을 불러오고 있습니다.");
        const response = await fetch("./admin-v9-predictions.json.gz?v=v15-round2");
        if (!response.ok) throw new Error("v9 제품별 시험 예측을 불러올 수 없습니다.");
        runtime.FS.writeFile("/predictions.gz", new Uint8Array(await response.arrayBuffer()));
        expression = [
          "import gzip",
          "payload = Path('/predictions.gz').read_bytes()",
          "bundle = json.loads(gzip.decompress(payload) if payload.startswith(b'\\x1f\\x8b') else payload)",
          "reevaluate_v9(csv_bytes, report_progress, reference, bundle)"
        ].join("\n");
        status("CSV의 양불 라벨과 PC 시험 예측으로 지표를 계산하고 있습니다.");
      } else {
        status("데이터를 정리하고 브라우저에서 모델을 새로 학습하고 있습니다.");
        expression = "run_analysis(csv_bytes, report_progress, reference)";
      }
      const result = await runtime.runPythonAsync(
        "from pathlib import Path\ncsv_bytes = Path('/input.csv').read_bytes()\nreference = json.loads(origin_reference_json)\n" + expression
      );
      self.postMessage({ type: "result", data: {...JSON.parse(result), mode:data.mode} });
    } finally {
      runtime.FS.unlink("/input.csv");
      if (runtime.FS.analyzePath("/predictions.gz").exists) runtime.FS.unlink("/predictions.gz");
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
