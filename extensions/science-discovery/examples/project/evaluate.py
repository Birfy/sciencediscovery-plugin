"""candidate.predict(series) predicts the next value from a list of numbers."""
import json, os

try:
    import candidate
    shards = [int(x) for x in os.environ["SCIENCE_AGENT_SHARDS"].split(",")]
    errors = []
    for i in shards:
        step = 1 + i % 4
        series = [i + j * step for j in range(5)]
        errors.append(abs(candidate.predict(series[:-1]) - series[-1]))
    result = dict(valid=True, metrics={"mae": sum(errors) / len(errors)})
except Exception:
    result = dict(valid=False, error="predict(series) failed")
with open(os.environ["SCIENCE_AGENT_RESULT"], "w") as out:
    json.dump(result, out)
