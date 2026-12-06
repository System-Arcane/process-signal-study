"""Export the aggregate v9 dashboard data from a local copy of the course experiment.

Example: python export_admin_results.py ../03_과제 --selection-dir ../결과_v15_261206/v4.3
Requires the same Python packages as the course experiment.
"""
import argparse
import json
import os
import re
from html import escape
import runpy
import shutil
import tempfile
from pathlib import Path
from io import BytesIO

import matplotlib
import numpy as np
import pandas as pd
from PIL import Image

matplotlib.use("Agg")

ANALYSIS_FILE = "통합분석_v12_261206.py"
RESULT_DIR = "결과_v12_261206"

KEYS = ["이상치 기준", "결측치", "추출", "SMOTE", "모델"]
METRICS = {"accuracy": "정확도", "precision": "정밀도", "recall": "재현율", "f1": "F1", "auc": "AUC"}
COUNTS = {"tn": "TN", "fp": "FP", "fn": "FN", "tp": "TP", "train": "학습 행", "test": "테스트 행"}


def presentation(run, rows):
    # Use the same limit and population across the introductory charts.
    reference_limit = run["DEFAULT_OUTLIER_LIMIT"]
    frame = run["df3_by_limit"][reference_limit]
    x = frame[run["target_sensors"]]
    y = frame["PassOrFail"].eq("N").astype(int)
    correlation = x.corrwith(y)
    profiles = []
    for col in correlation.abs().nlargest(3).index:
        good, fail = x.loc[y == 0, col].dropna(), x.loc[y == 1, col].dropna()
        edges = np.histogram_bin_edges(x[col].dropna(), bins=12)
        profiles.append(dict(key=col, r=float(correlation[col]), edges=edges.tolist(),
                             goodBins=np.histogram(good, edges)[0].tolist(), goodCount=len(good),
                             failBins=np.histogram(fail, edges)[0].tolist(), failCount=len(fail),
                             meanGood=float(good.mean()), meanFail=float(fail.mean())))
    signals = {}
    for col in ["Hopper_Temperature", "Max_Screw_RPM", "Barrel_Temperature_2", "Plasticizing_Time",
                "Max_Injection_Pressure", "Filling_Time", "Mold_Temperature_3"]:
        signals[col] = {name: {"median": round(float(x.loc[y == category, col].median()), 2),
                               "n": int(x.loc[y == category, col].count())}
                        for name, category in [("good", 0), ("fail", 1)]}
    methods = {"mean":"평균", "class":"클래스", "linear":"선형회귀", "tree":"결정나무", "knn":"KNN"}
    examples = [{"key": row["센서"], "missing": int(row["결측 칸 수"]),
                 "predictions": {key: float(row[method]) for key, method in methods.items()}}
                for row in run["default_examples"]]
    predictions = next(item["predictions"] for item in examples if item["key"] == "Plasticizing_Time")
    samples = {}
    for key, method in [("random","단순임의"), ("systematic","계통"), ("stratified","층화")]:
        train, test = run["split_data"](frame, method)
        samples[key] = dict(good=int(train.PassOrFail.eq("Y").sum()), fail=int(train.PassOrFail.eq("N").sum()),
                            testGood=int(test.PassOrFail.eq("Y").sum()), testFail=int(test.PassOrFail.eq("N").sum()))
    candidates = [r for r in rows if r["limit"] == reference_limit and r["impute"] != "클래스"
                  and r["recall"] >= .8 and r["auc"] >= .95]
    best = max(candidates, key=lambda r: (r["f1"], r["auc"]))
    return dict(meta=dict(referenceLimit=reference_limit, profiles=profiles, signals=signals, samples=samples, sampleSize=len(train),
                          example=dict(predictions=predictions), imputationExamples=examples,
                          cohorts=run["outlier_summary"].reset_index().to_dict("records"),
                          conditions={k: best[k] for k in KEYS_WEB}),
                runs=[{k: v for k,v in best.items() if k != "roc"}])


KEYS_WEB = ["limit", "impute", "sampling", "smote", "model"]


def save_correlation_heatmap(matrix, destination):
    # 같은 관측 쌍으로 계산한 25개 변수의 피어슨 상관행렬을 웹 해상도로 출력한다.
    from matplotlib import pyplot as plt
    from matplotlib.colors import Normalize

    with plt.rc_context({"font.family": "DejaVu Sans", "axes.unicode_minus": False}):
        fig = plt.figure(figsize=(12.45, 9.65), dpi=300, facecolor="white")
        ax = fig.add_axes([.162, .196, .735, .790])
        colors = matplotlib.colormaps["Spectral"]
        norm = Normalize(vmin=-1, vmax=1)
        plot = ax.imshow(matrix, cmap=colors, norm=norm, aspect="auto", interpolation="nearest")
        ticks = range(len(matrix))
        ax.set_xticks(ticks, labels=matrix.columns, rotation=90, fontsize=8.5)
        ax.set_yticks(ticks, labels=matrix.index, fontsize=8.5)
        ax.tick_params(length=2.4, pad=3, width=.65, color="#59636b", labelcolor="#141b20")
        ax.spines[:].set_visible(False)
        ax.get_xticklabels()[0].set_fontweight("bold")
        ax.get_yticklabels()[0].set_fontweight("bold")
        for (row, col), value in np.ndenumerate(matrix.to_numpy()):
            rgb = np.array(colors(norm(value))[:3])
            linear_rgb = np.where(rgb <= .04045, rgb / 12.92, ((rgb + .055) / 1.055) ** 2.4)
            dark = linear_rgb @ [.2126, .7152, .0722] < .179
            label = f"{value:.2f}".replace("-0.00", "0.00")
            ax.text(col, row, label, ha="center", va="center", color="white" if dark else "black", fontsize=7.9)
        colorbar = fig.colorbar(plot, cax=fig.add_axes([.920, .196, .020, .790]),
                                ticks=np.linspace(-1, 1, 9), format="%.2f")
        colorbar.outline.set_visible(False)
        colorbar.ax.tick_params(labelsize=8.5, length=2.8, pad=3, width=.65)
        buf = BytesIO()
        fig.savefig(buf, format="png", bbox_inches="tight", pad_inches=.095)
        plt.close(fig)
    with Image.open(buf) as source:
        source.convert("RGB").resize((2200, 1757), Image.Resampling.LANCZOS).save(
            destination, format="WEBP", lossless=True, method=6)


def save_knn_validation_chart(error_rows, reference_limit, destination):
    """Plot the equally weighted mean of the six validation sensor error ratios."""
    from matplotlib import pyplot as plt

    errors = pd.DataFrame(error_rows)
    validation = errors.loc[errors["이상치 기준"].eq(reference_limit) & errors["분할"].eq("검증")]
    by_sensor = validation.pivot(index="k", columns="대상 열", values="오차 비율").sort_index()
    if (list(by_sensor.index) != list(range(3, 11)) or by_sensor.shape[1] != 6
            or not np.isfinite(by_sensor.to_numpy()).all()):
        raise ValueError(f"Expected six validation error ratios for each k=3–10 at limit {reference_limit}")
    ratios = by_sensor.mean(axis=1)
    ink, accent, muted = "#286052", "#b0461e", "#475e57"
    with plt.rc_context({"font.family": "DejaVu Sans", "axes.unicode_minus": False}):
        fig = plt.figure(figsize=(5.05, 1.52), dpi=220, facecolor="white")
        ax = fig.add_axes([.105, .23, .85, .72])
        ax.set_xlim(2.8, 10.3)
        ax.set_ylim(.561, .675)
        ax.set_xticks(ratios.index)
        ax.set_yticks([.58, .62, .66])
        ax.tick_params(axis="both", length=0, pad=3.5, labelsize=11, labelcolor=muted)
        ax.spines[:].set_visible(False)
        ax.grid(axis="y", color="#d2ddd7", linewidth=.8)
        ax.plot(ratios.index, ratios, color=ink, marker="o", markersize=5.5, linewidth=2.4)
        selected_k = 8
        ax.vlines(selected_k, ax.get_ylim()[0], ratios.at[selected_k], color=accent,
                  linewidth=1.1, linestyles="dotted")
        ax.scatter(selected_k, ratios.at[selected_k], s=88, color=accent, edgecolors="white", zorder=3)
        for k, offset, align in [(3, (2, 2), "left"), (selected_k, (0, 9), "center"), (10, (1, 5), "right")]:
            chosen = k == selected_k
            ax.annotate(f"{ratios.at[k]:.4f}", (k, ratios.at[k]), xytext=offset,
                        textcoords="offset points", ha=align, va="bottom", color=accent if chosen else ink,
                        fontsize=12 if chosen else 9, fontweight="bold", zorder=4,
                        bbox={"facecolor": "white", "edgecolor": "none", "pad": .3})
        selected_tick = ax.get_xticklabels()[ratios.index.get_loc(selected_k)]
        selected_tick.set_color(accent)
        selected_tick.set_weight("bold")
        fig.savefig(destination, format="png")
        plt.close(fig)


def collect(course, heatmap_output=None, knn_output_dir=None):
    # The course script writes its results beside itself. Run it in a temporary
    # directory so rebuilding the site preserves all original course files.
    with tempfile.TemporaryDirectory() as temp:
        stage = Path(temp)
        dataset = Path("데이터셋/labeled_data_v9_261204.csv")
        (stage / dataset.parent).mkdir()
        shutil.copyfile(course / dataset, stage / dataset)
        script = stage / ANALYSIS_FILE
        shutil.copyfile(course / script.name, script)
        run = runpy.run_path(str(script), run_name="sensor_export")  # 센서 540개 실험만 게시

    actual = run["result_df"].set_index(KEYS, verify_integrity=True).sort_index()
    expected = pd.read_csv(course / RESULT_DIR / "통합_성능비교.csv").set_index(KEYS, verify_integrity=True).sort_index()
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
    deck = presentation(run, rows)
    reference_limit = deck["meta"]["referenceLimit"]
    if heatmap_output:
        frame = run["df3_by_limit"][reference_limit]
        sensors = frame[run["target_sensors"]].copy()
        sensors.insert(0, "PassOrFail", frame["PassOrFail"].eq("N").astype(int))
        save_correlation_heatmap(sensors.corr(), heatmap_output)
    if knn_output_dir is not None:
        save_knn_validation_chart(run["knn_error_rows"], reference_limit,
                                  knn_output_dir / f"knn-validation-limit{reference_limit}.png")
    return rows, deck


def matched_comparison(result_dir):
    """Read the v15 model selection on the systematic split of the limit-7 cohort."""
    manifest = pd.read_csv(result_dir / "기준7_계통추출_제품ID.csv", index_col="_id")
    images = pd.read_csv(result_dir / "v9_정렬이미지_제품별예측.csv", index_col="_id")
    selected = pd.read_csv(result_dir / "기준7_모델선정표.csv")
    ae = json.loads((result_dir / "기준7_오토인코더_학습정보.json").read_text(encoding="utf-8-sig"))
    test_scores = pd.read_csv(result_dir / "v9_공통ID_시험예측.csv", index_col="_id")
    if (not manifest.index.is_unique or not images.index.is_unique
            or set(manifest.index) != set(images.index)):
        raise ValueError("센서와 이미지 제품 ID 명단이 일치해야 합니다.")
    images = images.loc[manifest.index]
    splits = images["분할"].map({"시험": "시험", "학습 내 교차검증": "학습"})
    if not splits.equals(manifest["분할"]) or not images.PassOrFail.equals(manifest.PassOrFail):
        raise ValueError("센서와 이미지의 분할·양불 라벨이 다릅니다.")
    cohort = {}
    for key, split in (("train", "학습"), ("test", "시험")):
        labels = manifest.loc[manifest["분할"].eq(split), "PassOrFail"]
        if labels.empty or not labels.isin(["Y", "N"]).all():
            raise ValueError(f"잘못된 분할 또는 양불 라벨: {split}")
        cohort[key] = dict(n=len(labels), good=int(labels.eq("Y").sum()), fail=int(labels.eq("N").sum()))
    truth = manifest.loc[manifest["분할"].eq("시험"), "PassOrFail"]
    if not test_scores.index.is_unique or set(truth.index) != set(test_scores.index):
        raise ValueError("시험 예측과 센서 분할의 제품 ID가 다릅니다.")
    test_scores = test_scores.loc[truth.index]
    if not truth.equals(test_scores.PassOrFail):
        raise ValueError("시험 예측의 양불 라벨이 다릅니다.")
    models = []
    for row in selected.to_dict("records"):
        name, method = row["모델"], row["결측대체"]
        prefix = f"선정_RF_{method}" if name == "랜덤포레스트" else name
        pred = test_scores[prefix + "_경보"]
        if not pred.isin([0, 1]).all():
            raise ValueError(f"0 또는 1이 아닌 예측: {prefix}")
        for metric, label, flag in (("TN", "Y", 0), ("FP", "Y", 1), ("FN", "N", 0), ("TP", "N", 1)):
            if row[metric] != (truth.eq(label) & pred.eq(flag)).sum():
                raise ValueError(f"선정표와 제품별 예측이 다릅니다: {prefix}, {metric}")
        models.append(dict(name=name, imputation=method, input=row["입력"],
                           tn=row["TN"], fp=row["FP"], fn=row["FN"], tp=row["TP"],
                           recall=row["재현율"], f1=row["F1"], roc_auc=row["AUC"]))
    expected = {("랜덤포레스트", m) for m in ("평균", "선형회귀", "결정나무", "KNN")}
    expected.update({("오토인코더", "결정나무"), ("CNN", "해당 없음")})
    if len(models) != 6 or {(m["name"], m["imputation"]) for m in models} != expected:
        raise ValueError("선정표에는 랜덤포레스트 네 조건 및 오토인코더와 CNN이 필요합니다.")
    order = ["평균", "선형회귀", "결정나무", "KNN"]
    models.sort(key=lambda row: order.index(row["imputation"]) if row["name"] == "랜덤포레스트"
                else 4 if row["name"] == "오토인코더" else 5)
    held_out = images.loc[splits.eq("학습") & images.PassOrFail.eq("N"), "CNN_448x64_경보"]
    return dict(version="v15", cohort=cohort, models=models,
                ae={k: ae[k] for k in ("normal_fit", "normal_calibration", "sensor_count", "threshold")},
                cnn=dict(oof_fail=len(held_out), oof_detected=int(held_out.sum())))


DECK_PREFIX = "window.INTEGRATED = "


def write_deck(path, deck, comparison):
    # Keep the six decision rows readable when the HTML is opened without JavaScript.
    page = path.with_name("index.html")
    if page.exists():
        models_html = []
        for model in comparison["models"]:
            name = model["name"]
            source = "합성 이미지 448×64" if name == "CNN" else "공정 센서"
            tp, fp, fn, tn = (model[k] for k in ("tp", "fp", "fn", "tn"))
            cells = (model["imputation"], f"{tp+fp+fn+tn}개", f"{tp} / {tp+fn}", f"{fp} / {tn+fp}",
                     f"{model['recall']:.1%}", f"{model['f1']:.3f}", f"{model['roc_auc']:.4f}")
            models_html.append(f'<tr><th scope="row">{escape(name)}<small>{source}</small></th>' +
                               "".join(f"<td>{escape(cell)}</td>" for cell in cells) + "</tr>")
        html = page.read_text(encoding="utf-8")
        pattern = r'(<table\b[^>]*\bid="method-reference-seven"[^>]*>(?:(?!</table>).)*?<tbody>).*?(</tbody>)'
        updated, count = re.subn(pattern, lambda m: m[1] + "\n" + "\n".join(models_html) + "\n" + m[2],
                                 html, flags=re.DOTALL)
        if count != 1:
            raise ValueError(f"모델 선정 표를 찾을 수 없습니다: {page}")
        if html != updated:
            page.write_text(updated, encoding="utf-8")
    deck["meta"].pop("decisionAlternatives", None)
    deck["meta"]["matchedComparison"] = comparison
    path.write_text(DECK_PREFIX + json.dumps(deck, ensure_ascii=False, allow_nan=False) + ";\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("course", type=Path, help="Course directory with the v12 sensor grid")
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("admin-results.json"))
    parser.add_argument("--comparison-only", action="store_true", help="Update the shared-ID results in an existing deck")
    parser.add_argument("--selection-dir", type=Path, help="Directory containing v15 기준7_모델선정표.csv")
    args = parser.parse_args()
    deck_file = args.output.with_name("v9-presentation.js")
    comparison = matched_comparison(args.selection_dir or args.course / "결과_v15_261206" / "v4.3")
    if args.comparison_only:
        existing = deck_file.read_text(encoding="utf-8-sig").strip()
        if not existing.startswith(DECK_PREFIX) or not existing.endswith(";"):
            raise ValueError(f"Unexpected presentation data format: {deck_file}")
        write_deck(deck_file, json.loads(existing[len(DECK_PREFIX):-1]), comparison)
        print(f"6 model selection rows -> {deck_file}")
        raise SystemExit(0)

    rows, deck = collect(args.course.resolve(), args.output.with_name("v9-sensor-correlations.webp"),
                         args.output.parent)
    with tempfile.NamedTemporaryFile(mode="w", encoding="utf-8", dir=args.output.parent, delete=False) as output:
        temp_path = Path(output.name)
    try:
        with temp_path.open("w", encoding="utf-8") as output:
            json.dump(rows, output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        os.replace(temp_path, args.output)
    finally:
        temp_path.unlink(missing_ok=True)
    write_deck(deck_file, deck, comparison)
    print(f"{len(rows)} experiments -> {args.output}")
