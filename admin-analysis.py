"""브라우저에서 실행하는 통합분석.py의 계산 부분. 양성 클래스는 불량(N)이다."""
import csv
import io
import json

import numpy as np
import pandas as pd
from imblearn.over_sampling import SMOTE
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LinearRegression
from sklearn.metrics import (accuracy_score, confusion_matrix, f1_score, precision_score,
                             recall_score, roc_auc_score, roc_curve)
from sklearn.model_selection import train_test_split
from sklearn.neighbors import KNeighborsClassifier, KNeighborsRegressor
from sklearn.preprocessing import StandardScaler
from sklearn.tree import DecisionTreeClassifier, DecisionTreeRegressor

SEED = 1234
TEST_SIZE = 0.3
OUTLIER_LIMITS = (2, 3, 4, 5, 6, 7)
IMPUTES = ('클래스', '평균', '선형회귀', '결정나무', 'KNN')
SAMPLINGS = ('단순임의', '계통', '층화')
MODELS = ('결정나무', '랜덤포레스트', 'KNN')
SENSORS = [
    'Injection_Time', 'Filling_Time', 'Plasticizing_Time', 'Cycle_Time', 'Clamp_Close_Time',
    'Cushion_Position', 'Switch_Over_Position', 'Plasticizing_Position', 'Clamp_Open_Position',
    'Max_Injection_Speed', 'Max_Screw_RPM', 'Average_Screw_RPM', 'Max_Injection_Pressure',
    'Max_Switch_Over_Pressure', 'Max_Back_Pressure', 'Average_Back_Pressure',
    *(f'Barrel_Temperature_{n}' for n in range(1, 8)), 'Hopper_Temperature',
    *(f'Mold_Temperature_{n}' for n in range(1, 13)), 'est_shear_rate_s_inv',
    'est_viscosity_Pa_s', 'scn_vp_fill_set_pct', 'scn_hold_pressure_MPa',
]


def read_input(csv_bytes):
    try:
        content = csv_bytes.decode('utf-8-sig')
    except UnicodeDecodeError:
        try:
            content = csv_bytes.decode('cp949')
        except UnicodeDecodeError as exc:
            raise ValueError('UTF-8 또는 CP949 인코딩의 CSV를 선택하세요.') from exc

    stream = io.StringIO(content, newline='')
    reader = csv.reader(stream)
    header = next(reader, [])
    required = ['_id', 'PassOrFail', *SENSORS]
    absent = [field for field in required if field not in header]
    if absent:
        raise ValueError('v7 CSV에 필요한 열이 없습니다: ' + ', '.join(absent))
    if len(set(header)) != len(header):
        raise ValueError('CSV에 이름이 중복된 열이 있습니다.')
    for row in reader:
        if row and len(row) != len(header):
            raise ValueError(f'CSV의 {reader.line_num}번째 줄에서 열 개수가 헤더와 다릅니다.')

    stream.seek(0)
    df = pd.read_csv(stream, usecols=required, dtype={'_id': str})
    if df.empty:
        raise ValueError('CSV에 데이터 행이 없습니다.')
    if df['_id'].isna().any() or df['_id'].str.strip().eq('').any():
        raise ValueError('_id가 비어 있는 데이터 행이 있습니다.')
    if not df['PassOrFail'].isin(['Y', 'N']).all():
        raise ValueError('PassOrFail에는 Y(양품) 또는 N(불량)만 사용할 수 있습니다.')
    for col in SENSORS:
        try:
            values = df[col].replace(['', '?', '--', 'NA', 'nan', 'Nan', 'NaN'], np.nan).astype(float)
        except (TypeError, ValueError) as exc:
            raise ValueError(f'{col} 열에 숫자로 변환할 수 없는 값이 있습니다.') from exc
        if np.isinf(values).any():
            raise ValueError(f'{col} 열에 무한대가 있습니다.')
        df[col] = values.round(2)
    input_rows = len(df)
    df = df.drop_duplicates('_id', keep='first').reset_index(drop=True)
    if df['PassOrFail'].nunique() != 2:
        raise ValueError('중복 제거 후 양품(Y)과 불량(N)이 모두 있어야 합니다.')
    features = [col for col in SENSORS if df[col].nunique() > 1]
    if len(features) < 2:
        raise ValueError('결측치 회귀에 사용할 서로 다른 값이 있는 공정변수가 2개 이상 필요합니다.')
    return df, features, input_rows


def outlier_test(x):
    Q1 = x.quantile(1 / 4)
    Q3 = x.quantile(3 / 4)
    IQR = Q3 - Q1
    return (x < Q1 - 1.5 * IQR) | (x > Q3 + 1.5 * IQR)


def split_data(df, sampling):
    if sampling == '단순임의':
        return train_test_split(df, test_size=TEST_SIZE, random_state=SEED)
    if sampling == '층화':
        return train_test_split(df, test_size=TEST_SIZE, random_state=SEED,
                                stratify=df['PassOrFail'])
    # 계통: 현재 행 순서(v7은 셔플된 순서)에서 무작위 시작점 + 일정 간격으로 테스트 행 선택
    n_test = int(np.ceil(len(df) * TEST_SIZE))
    step = len(df) / n_test
    start = np.random.RandomState(SEED).uniform(0, step)
    test = df.iloc[(start + np.arange(n_test) * step).astype(int)]
    return df.drop(index=test.index), test


KNN_INPUTS = [3, 5, 10, 'all']                   # 스피어만 상관 상위 몇 개를 입력으로 쓸지


KNN_FITS = ['mean_input', 'complete_input']      # 입력 빈칸을 평균으로 채움 / 입력이 다 있는 행만 사용


KNN_KS = [3, 5, 7, 9]


def knn_rank(data, col):
    # 목표 열과 스피어만 상관 절댓값이 큰 순서대로 입력 후보 정렬
    ranked = data.corr(method='spearman')[col].drop(col).abs().dropna().sort_values(ascending=False)
    if ranked.empty:    # 상관계수가 정의되지 않으면 값이 변하는 열을 후보로
        others = data.drop(columns=col)
        return others.columns[others.nunique() > 1].tolist()
    return ranked.index.tolist()


def knn_fit(data, col, inputs, fit_method, k):
    x = data[inputs]
    if fit_method == 'complete_input':
        x = x.dropna()
    if len(x) < k or x.mean().isna().any():
        return None
    means = x.mean()
    y = data.loc[x.index, col]
    scaler = StandardScaler().fit(x.fillna(means).values)
    knn = KNeighborsRegressor(n_neighbors=k).fit(scaler.transform(x.fillna(means).values), y)
    return knn, scaler, means, y.mean()


def knn_predict(fitted, data, inputs):
    knn, scaler, means, y_mean = fitted
    x = data[inputs]
    pred = knn.predict(scaler.transform(x.fillna(means).values))
    pred[x.isna().all(axis=1).values] = y_mean    # 선택한 입력이 전부 빈칸이면 목표 열 평균
    return pred


def impute_knn(x):
    out = x.copy()
    for col in x.columns[x.isna().any()]:
        observed = x[x[col].notna()]
        if len(observed) < 10:
            continue
        fit_data, val_data = train_test_split(observed, test_size=0.2, random_state=SEED)
        rank = knn_rank(fit_data, col)
        best = None     # (검증 MAE, 입력 후보, 학습 방법, k)
        for n_input in KNN_INPUTS:
            if n_input != 'all' and n_input > len(rank):
                continue
            inputs = rank if n_input == 'all' else rank[:n_input]
            for fit_method in KNN_FITS:
                for k in KNN_KS:
                    fitted = knn_fit(fit_data, col, inputs, fit_method, k) if inputs else None
                    if fitted is None:
                        continue
                    mae = (val_data[col] - knn_predict(fitted, val_data, inputs)).abs().mean()
                    if best is None or mae < best[0]:
                        best = (mae, n_input, fit_method, k)
        if best is None:
            continue
        # 고른 조건으로 값이 있는 행 전체에 다시 학습한 뒤 빈칸 예측
        _, n_input, fit_method, k = best
        rank = knn_rank(observed, col)
        inputs = rank if n_input == 'all' else rank[:n_input]
        fitted = knn_fit(observed, col, inputs, fit_method, k)
        if fitted is not None:
            missing = x[col].isna()
            out.loc[missing, col] = knn_predict(fitted, x[missing], inputs)
    return out


def impute_linear(x):
    # 선형회귀 결측치(팀원 방식): 목표 열과 상관계수 절댓값 상위 3개 변수만 입력으로 사용
    # 입력 변수의 빈칸은 중앙값으로 대체, 학습 행이 10개 미만이면 건너뜀
    corr = x.corr()
    x_in = x.fillna(x.median())
    out = x.copy()
    for col in x.columns[x.isna().any()]:
        features = corr[col].drop(col).abs().dropna().nlargest(3).index
        observed = x[col].notna()
        if len(features) == 0 or observed.sum() < 10:
            continue
        reg = LinearRegression().fit(x_in.loc[observed, features], x.loc[observed, col])
        out.loc[~observed, col] = reg.predict(x_in.loc[~observed, features])
    return out


def impute(method, x, y):
    mean = x.mean()
    if method == '평균':
        return x.fillna(mean)

    if method == '클래스':
        # 양품은 양품 평균, 불량은 불량 평균으로 채움
        # 주의: 정답(양불)을 보고 채우므로 성능이 실제보다 높게 나올 수 있음
        class_mean = x.groupby(y).mean()
        return x.fillna(class_mean.loc[y].set_axis(x.index)).fillna(mean)

    # 회귀로 못 채운 빈칸(건너뛴 열)은 전체 평균으로 채움
    if method == '선형회귀':
        return impute_linear(x).fillna(mean)
    if method == 'KNN':
        return impute_knn(x).fillna(mean)

    # 결정나무: 빈칸이 있는 열을 나머지 공정변수 전부로 예측해서 채움
    # 입력으로 쓰는 다른 열의 빈칸은 NaN 그대로 넣음 (나무가 직접 처리, scikit-learn 1.3 이상 필요)
    out = x.copy()
    for col in x.columns[x.isna().any()]:
        inputs = x.columns.drop(col)
        observed = x[col].notna()
        reg = DecisionTreeRegressor(random_state=SEED).fit(x.loc[observed, inputs], x.loc[observed, col])
        out.loc[~observed, col] = reg.predict(x.loc[~observed, inputs])
    return out


def make_model(name):
    if name == '결정나무':
        return DecisionTreeClassifier(random_state=SEED)
    if name == '랜덤포레스트':
        # 13-2.py에서 베이지안 최적화 후 사용한 값 그대로
        return RandomForestClassifier(n_estimators=200, max_depth=25, max_leaf_nodes=25,
                                      min_samples_leaf=1, min_samples_split=2, random_state=0)
    return KNeighborsClassifier(n_neighbors=3)


def evaluate(limit, imp, sampling, smote, name, fit_x, fit_y, te_x, te_y):
    model = make_model(name).fit(fit_x, fit_y)
    pred = model.predict(te_x)
    prob = model.predict_proba(te_x)[:, 1]
    tn, fp, fn, tp = confusion_matrix(te_y, pred, labels=[0, 1]).ravel()
    fpr, tpr, _ = roc_curve(te_y, prob)
    return {
        'limit': limit, 'impute': imp, 'sampling': sampling, 'smote': smote, 'model': name,
        'accuracy': float(accuracy_score(te_y, pred)),
        'precision': float(precision_score(te_y, pred, zero_division=0)),
        'recall': float(recall_score(te_y, pred, zero_division=0)),
        'f1': float(f1_score(te_y, pred, zero_division=0)), 'auc': float(roc_auc_score(te_y, prob)),
        'tn': int(tn), 'fp': int(fp), 'fn': int(fn), 'tp': int(tp),
        'train': len(fit_y), 'test': len(te_y), 'roc': list(zip(fpr.tolist(), tpr.tolist())),
    }


def run_analysis(csv_bytes, progress):
    df, features, input_rows = read_input(csv_bytes)
    outliers = df[features].apply(outlier_test).sum(axis=1)
    rows = []
    total = len(OUTLIER_LIMITS) * len(SAMPLINGS) * len(IMPUTES) * 2 * len(MODELS)
    progress(0, total)
    for limit in OUTLIER_LIMITS:
        subset = df[outliers < limit]
        x = subset[features]
        y = (subset['PassOrFail'] == 'N').astype(int)
        if y.nunique() < 2 or y.value_counts().min() < 2:
            raise ValueError(f'이상치 기준 {limit}에서 양품과 불량을 학습·테스트로 분할할 수 없습니다.')
        empty = x.columns[x.isna().all()].tolist()
        if empty:
            raise ValueError(f'이상치 기준 {limit}에서 관측값이 없는 열: ' + ', '.join(empty))

        # 같은 기준·추출에서 모든 대체 방법이 같은 제품으로 평가되도록 분할 인덱스만 미리 구한다.
        splits = {}
        for sampling in SAMPLINGS:
            train, test = split_data(subset, sampling)
            tr_y, te_y = y[train.index], y[test.index]
            if te_y.nunique() != 2:
                raise ValueError(f'기준 {limit} · {sampling} 테스트 표본에 양품과 불량이 모두 필요합니다.')
            if tr_y.nunique() != 2 or (tr_y.value_counts().nunique() > 1 and tr_y.value_counts().min() < 6):
                raise ValueError(f'기준 {limit} · {sampling}에서 SMOTE에 필요한 소수 클래스 학습 표본이 부족합니다(최소 6개).')
            splits[sampling] = (train.index, test.index, tr_y, te_y)

        # 통합분석.py와 같이 결측 대체와 표준화는 이상치 제거 후 전체 부분집합으로 적합한다.
        for imp in IMPUTES:
            filled = impute(imp, x, y)
            scaled = pd.DataFrame(StandardScaler().fit_transform(filled), index=x.index, columns=x.columns)
            for sampling, (tr_index, te_index, tr_y, te_y) in splits.items():
                tr_x, te_x = scaled.loc[tr_index].values, scaled.loc[te_index].values
                sm_x, sm_y = SMOTE(random_state=SEED).fit_resample(tr_x, tr_y)
                for smote, fit_x, fit_y in (('미적용', tr_x, tr_y), ('적용', sm_x, sm_y)):
                    for name in MODELS:
                        rows.append(evaluate(limit, imp, sampling, smote, name, fit_x, fit_y, te_x, te_y))
                        progress(len(rows), total)
    return json.dumps({'rows': rows, 'inputRows': input_rows, 'uniqueRows': len(df),
                       'features': len(features)}, ensure_ascii=False, separators=(',', ':'), allow_nan=False)
