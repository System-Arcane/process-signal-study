"""Train the desktop v15 models and export test scores for browser re-evaluation.

python export_v9_predictions.py PATH_TO_COURSE --equivalent-data PATH_TO_COURSE/labeled_data_v9_261204.csv
The published admin-results.json is the numerical reference for all 540 runs.
"""
import argparse
import gzip
import hashlib
import json
import os
import runpy
import shutil
import tempfile
from pathlib import Path
from unittest.mock import patch

import numpy as np
import pandas as pd
from sklearn import metrics

from export_admin_results import ANALYSIS_FILE, IMAGE_DATA, KEYS_WEB


def train(course, data):
    # Observe the arguments already used for evaluation, including discrete votes.
    # Keep the original classifier, its training data and its metrics intact.
    scores, decisions = [], []
    roc_curve, confusion_matrix = metrics.roc_curve, metrics.confusion_matrix

    def capture_scores(truth, probability, *args, **kwargs):
        scores.append((truth.copy(), np.asarray(probability, dtype=np.float64).copy()))
        return roc_curve(truth, probability, *args, **kwargs)

    def capture_decisions(truth, prediction, *args, **kwargs):
        decisions.append((truth.copy(), np.asarray(prediction).copy()))
        return confusion_matrix(truth, prediction, *args, **kwargs)

    with tempfile.TemporaryDirectory() as temporary:
        directory = Path(temporary)
        (directory / IMAGE_DATA.parent).mkdir()
        shutil.copyfile(data, directory / IMAGE_DATA)
        script = directory / ANALYSIS_FILE
        shutil.copyfile(course / ANALYSIS_FILE, script)
        with patch.object(metrics, "roc_curve", capture_scores), patch.object(
            metrics, "confusion_matrix", capture_decisions
        ):
            run = runpy.run_path(str(script), run_name="sensor_export")
    return run, scores, decisions


def check_predictions(expected, truth, scores, decisions):
    tn, fp, fn, tp = metrics.confusion_matrix(truth, decisions, labels=[0, 1]).ravel()
    counts = [expected[k] for k in ("tn", "fp", "fn", "tp", "test")]
    np.testing.assert_array_equal([tn, fp, fn, tp, len(truth)], counts)
    observed = [
        metrics.accuracy_score(truth, decisions),
        metrics.precision_score(truth, decisions, zero_division=0),
        metrics.recall_score(truth, decisions, zero_division=0),
        metrics.f1_score(truth, decisions, zero_division=0),
        metrics.roc_auc_score(truth, scores),
    ]
    np.testing.assert_allclose(observed, [expected[k] for k in
        ("accuracy", "precision", "recall", "f1", "auc")], atol=1e-12, rtol=0)
    fpr, tpr, _ = metrics.roc_curve(truth, scores)
    np.testing.assert_allclose(np.column_stack([fpr, tpr]), expected["roc"], atol=1e-12, rtol=0)


def build(course, data, reference):
    run, scores, decisions = train(course, data)
    expected = {tuple(row[k] for k in KEYS_WEB): row for row in reference}
    if len(reference) != 540 or len(expected) != 540 or set(run["roc_curves"]) != set(expected):
        raise ValueError("The dataset must reproduce all 540 reference conditions")
    frame = run["df1"]
    # Positions refer to the input CSV after retaining the first occurrence of each _id.
    input_rows = pd.read_csv(data, usecols=["_id", "PassOrFail"], dtype={"_id": str})
    input_rows = input_rows.drop_duplicates("_id", keep="first").reset_index(drop=True)
    pd.testing.assert_frame_equal(frame[["_id", "PassOrFail"]], input_rows, check_dtype=False)
    labels = input_rows.PassOrFail.eq("N").astype(int)
    fits = run["result_df"].set_index(["이상치 기준", "결측치", "추출", "SMOTE", "모델"], verify_integrity=True)
    splits, runs = {}, []
    for key, (truth, probability), (vote_truth, prediction) in zip(run["roc_curves"], scores, decisions, strict=True):
        pd.testing.assert_series_equal(truth, vote_truth)
        positions = truth.index.to_list()
        if truth.index.has_duplicates or not np.array_equal(labels.iloc[positions], truth):
            raise ValueError(f"Invalid test positions for {key}")
        limit, method, sampling, smote, model = key
        split_key = f"{limit}:{sampling}"
        if splits.setdefault(split_key, positions) != positions:
            raise ValueError(f"Test positions differ within {split_key}")
        check_predictions(expected[key], labels.iloc[positions], probability, prediction)
        train_count = int(fits.at[key, "학습 행"])
        if train_count != expected[key]["train"]:
            raise ValueError(f"Training count differs for {key}")
        item = dict(zip(KEYS_WEB, key), train=train_count, scores=probability.tolist())
        flips = np.flatnonzero((probability > .5) != prediction)
        if flips.size:
            item["flips"] = flips.tolist()
        runs.append(item)
    if len(splits) != 18:
        raise ValueError("Expected 18 distinct split keys")
    return {"version": 1, "splits": splits, "runs": runs}


def input_hashes(primary, equivalents):
    # Approve an alias only if every row contributes the same model input,
    # in the same order, after the course's two-decimal sensor conversion.
    reader = runpy.run_path(str(Path(__file__).with_name("admin-analysis.py")))
    columns = ["_id", "PassOrFail", *reader["SENSORS"]]

    def load(path):
        raw = path.read_bytes()
        frame = pd.read_csv(path, usecols=columns, dtype={"_id": str})[columns]
        numeric = frame[reader["SENSORS"]].replace(["?", "--"], np.nan)
        numeric = numeric.replace(r"^ERR.*$", np.nan, regex=True).astype(float).round(2)
        frame[reader["SENSORS"]] = numeric
        return hashlib.sha256(raw).hexdigest(), frame

    original_hash, reference = load(primary)
    approved = [original_hash]
    for path in equivalents:
        digest, candidate = load(path)
        pd.testing.assert_frame_equal(candidate, reference, check_exact=True)
        if digest not in approved:
            approved.append(digest)
    return approved


def main():
    root = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("course", type=Path)
    parser.add_argument("--data", type=Path)
    parser.add_argument("--equivalent-data", type=Path, action="append", default=[],
                        help="Also accept this byte-distinct CSV after checking its ordered model inputs")
    parser.add_argument("--reference", type=Path, default=root / "admin-results.json")
    parser.add_argument("--output", type=Path, default=root / "admin-v9-predictions.json.gz")
    args = parser.parse_args()
    reference = json.loads(args.reference.read_text(encoding="utf-8"))
    primary = args.data or args.course / IMAGE_DATA
    approved = input_hashes(primary, args.equivalent_data)
    bundle = build(args.course, primary, reference)
    bundle["inputSHA256"] = approved
    payload = json.dumps(bundle, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode("utf-8")
    compressed = gzip.compress(payload, compresslevel=9, mtime=0)
    with tempfile.NamedTemporaryFile(dir=args.output.parent, delete=False) as output:
        temporary = Path(output.name)
    try:
        temporary.write_bytes(compressed)
        os.replace(temporary, args.output)
    finally:
        temporary.unlink(missing_ok=True)
    print(f"{len(bundle['runs'])} runs, {len(bundle['splits'])} splits, {len(compressed)} bytes -> {args.output}")


if __name__ == "__main__":
    main()
