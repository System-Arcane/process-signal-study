"""Export the aggregate v7 dashboard data from a local copy of the course experiment.

Example: python export_admin_results.py ../데이터분석입문
Requires the same Python packages as 통합분석.py.
"""
import argparse
import json
import os
import runpy
import shutil
import tempfile
from pathlib import Path

import matplotlib
import numpy as np
import pandas as pd

matplotlib.use("Agg")

KEYS = ["이상치 기준", "결측치", "추출", "SMOTE", "모델"]
METRICS = {"accuracy": "정확도", "precision": "정밀도", "recall": "재현율", "f1": "F1", "auc": "AUC"}
COUNTS = {"tn": "TN", "fp": "FP", "fn": "FN", "tp": "TP", "train": "학습 행", "test": "테스트 행"}


def collect(course):
    # The course script writes its results beside itself. Run it in a temporary
    # directory so rebuilding the site preserves all original course files.
    with tempfile.TemporaryDirectory() as temp:
        stage = Path(temp)
        dataset = Path("데이터셋/labeled_data_v7_261203.csv")
        (stage / dataset.parent).mkdir()
        shutil.copyfile(course / dataset, stage / dataset)
        script = stage / "통합분석.py"
        shutil.copyfile(course / script.name, script)
        run = runpy.run_path(str(script), run_name="__main__")

    actual = run["result_df"].set_index(KEYS, verify_integrity=True).sort_index()
    expected = pd.read_csv(course / "결과/통합_성능비교.csv").set_index(KEYS, verify_integrity=True).sort_index()
    pd.testing.assert_frame_equal(actual, expected, rtol=1e-10, atol=1e-12)
    rows = []
    for key, values in expected.iterrows():
        fpr, tpr, auc = run["roc_curves"][key]
        if not np.isclose(auc, values["AUC"], rtol=1e-10, atol=1e-12):
            raise ValueError(f"ROC AUC mismatch for {key}")
        limit, impute, sampling, smote, model = key
        rows.append({
            "limit": int(limit), "impute": impute, "sampling": sampling, "smote": smote, "model": model,
            **{name: float(values[col]) for name, col in METRICS.items()},
            **{name: int(values[col]) for name, col in COUNTS.items()},
            "roc": list(zip(fpr.tolist(), tpr.tolist())),
        })
    return rows


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("course", type=Path, help="Directory containing 통합분석.py, 데이터셋 and 결과")
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("admin-results.json"))
    args = parser.parse_args()
    rows = collect(args.course.resolve())
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=args.output.parent, delete=False) as output:
        temp_path = Path(output.name)
    try:
        with temp_path.open("w", encoding="utf-8") as output:
            json.dump(rows, output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        os.replace(temp_path, args.output)
    finally:
        temp_path.unlink(missing_ok=True)
    print(f"{len(rows)} experiments -> {args.output}")
