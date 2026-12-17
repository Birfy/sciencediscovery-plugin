"""CSV adapter for the native SD dataset_metric engine and its held-out gate."""
import csv
import io
import json
import math
import tempfile
from pathlib import Path

from . import lab
from .programs import ExperimentError

METRICS = {"mae": "minimize", "rmse": "minimize", "accuracy": "maximize", "r2": "maximize"}
ROLES = ("rollout", "gate", "test")


def settings(m):
    metric = m.get("metric")
    if not isinstance(metric, str) or metric not in METRICS:
        raise ExperimentError("数据集指标支持 mae、rmse、accuracy 或 r2。")
    direction = METRICS[metric]
    m.setdefault("direction", direction)
    norm = "reciprocal" if direction == "minimize" else "identity"
    if m["direction"] != direction or m.get("normalize", norm) != norm:
        raise ExperimentError(f"{metric} 需使用 {direction} 和 {norm}。")
    target = m.get("targetColumn")
    if not isinstance(target, str) or not target.strip() or len(target) > 160:
        raise ExperimentError("请用 targetColumn 指定目标列。")
    split = m.get("split")
    required = {"rolloutShards", "gateShards", "testShards", "seed", "shardRows"}
    if (not isinstance(split, dict) or set(split) - required - {"trainRows"}
            or any(type(split.get(k)) is not int for k in required)
            or not 0 <= split["seed"] < 2**32 or split["shardRows"] < 1
            or split["rolloutShards"] < 4 or split["gateShards"] < max(8, split["rolloutShards"])
            or split["testShards"] < 1 or sum(split[r + "Shards"] for r in ROLES) > 128
            or (split.get("trainRows") is not None
                and (type(split["trainRows"]) is not int or split["trainRows"] < 1))):
        raise ExperimentError("请检查 split。探索至少 4 片，复评至少 8 片且不少于探索，测试至少 1 片，合计至多 128 片。需指定每片行数和非负 32 位种子。")
    return dict(targetColumn=target, split=split, normalize=norm)


def indices(split, role):
    start = sum(split[k + "Shards"] for k in ROLES[:ROLES.index(role)])
    return range(start, start + split[role + "Shards"])


def plan(count, split):
    """Match services/api/src/evolution/dataset.ts planSplit (mulberry32)."""
    size = split["shardRows"]
    measured = size * sum(split[r + "Shards"] for r in ROLES)
    n = split.get("trainRows") or count - measured
    if n < 1 or n + measured > count:
        raise ExperimentError(f"CSV 只有 {count} 行，分片需要 {measured} 行，还需保留训练集。")
    order = list(range(count))
    mask = 0xffffffff
    state = split["seed"]
    for i in range(count - 1, 0, -1):
        state = (state + 0x6d2b79f5) & mask
        v = ((state ^ (state >> 15)) * (1 | state)) & mask
        v = ((v + ((v ^ (v >> 7)) * (61 | v))) ^ v) & mask
        j = ((v ^ (v >> 14)) * (i + 1)) >> 32
        order[i], order[j] = order[j], order[i]
    return dict(trainRows=order[:n], shards=[
        dict(index=i, role=role, rows=order[n + i*size:n + (i+1)*size])
        for role in ROLES for i in indices(split, role)
    ])


def table(text, meta):
    try:
        reader = csv.reader(io.StringIO(text, newline=""), strict=True)
        header = next(reader)
        if len(header) < 2 or len(set(header)) != len(header) or not all(c.strip() for c in header):
            raise ValueError
        target = header.index(meta["targetColumn"])
        rows = [r for r in reader if r]
        if any(len(r) != len(header) or not math.isfinite(float(r[target])) for r in rows):
            raise ValueError
    except (ValueError, StopIteration, csv.Error):
        raise ExperimentError("请检查 CSV 表头、列数和目标列。目标值须为有限数值。") from None
    return header, rows, target, plan(len(rows), meta["split"])


def stage(root, d, text):
    header, rows, target, groups = table(text, d["dataset"])
    key = d["metric"]
    if key not in METRICS or len(rows) != d["dataset"]["rows"]:
        raise ExperimentError("数据集与设计不符。")
    base = root / key
    base.mkdir(parents=True)
    with (base / "train.csv").open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(header)
        writer.writerows(rows[i] for i in groups["trainRows"])
    shards = []
    for group in groups["shards"]:
        i = group["index"]
        folder = base / str(i)
        folder.mkdir()
        truth = []
        with (folder / "test.csv").open("w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(header[:target] + header[target+1:])
            for row in group["rows"]:
                r = rows[row]
                truth.append(float(r[target]))
                writer.writerow(r[:target] + r[target+1:])
        (folder / "truth.json").write_text(json.dumps(truth), encoding="utf-8")
        shards.append(dict(index=i, role=group["role"], train=f"{key}/train.csv",
                           test=f"{key}/{i}/test.csv", truth=f"{key}/{i}/truth.json"))
    manifest = dict(schemaVersion=1, criteria={key: dict(shards=shards)})
    (root / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")


def criterion(d, text):
    meta = d["dataset"]
    return dict(kind="dataset_metric", datasetCas=["sha256:" + lab.digest(text)],
                metric=dict(name=d["metric"], direction=d["direction"]),
                target=meta["targetColumn"], split=meta["split"])


def measure(d, code, text, slots, stop):
    from . import programs
    from .sciencediscovery_evolve import measurement
    with tempfile.TemporaryDirectory(prefix="sd-measure-") as tmp:
        stage(Path(tmp), d, text)
        data = measurement.load_dataset(tmp, programs.card(d, text))
        result = measurement.measure_shards(code, data, slots, capability=programs.capability(),
                                            timeout=8, should_stop=stop)
        if stop and stop():
            raise InterruptedError
        if not result.ok or not math.isfinite(result.values.get(d["metric"], math.nan)):
            # Use the same gate as the runner. Do not copy raw stderr or a row
            # from an untrusted program into the UI.
            from .sciencediscovery_evolve.vendor.puct.program import validate_source
            valid, reason = validate_source(code)
            if not valid:
                if reason == "name 'open' is not allowed":
                    raise ExperimentError(
                        "数据集程序不允许直接调用 open()。请用 pandas.read_csv 读取传入的训练表和测试表，修改后重新提交清单。"
                    )
                if reason == "missing train_and_predict function":
                    raise ExperimentError("数据集程序缺少 train_and_predict(train_path, test_path) 函数。")
                if reason.startswith("SyntaxError:"):
                    raise ExperimentError("数据集程序存在 Python 语法错误，请检查代码后重新提交。")
                raise ExperimentError("数据集程序未通过执行前检查。请核对导入模块、顶层语句和允许的函数。")
            raise ExperimentError("数据集预测失败。请检查 train_and_predict 接口、依赖、预测数量和数值。")
        return result.values[d["metric"]]
