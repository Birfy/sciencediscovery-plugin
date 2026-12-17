"""Diagnostic boundaries. Never include a script's output in an engine error."""
import unittest
from unittest.mock import patch

from package.plugins.research import programs


class Diagnostics(unittest.TestCase):
    def test_only_known_categories_are_shared(self):
        for message, expected in [
            ("the evaluator wrote neither the result file", "SCIENCE_AGENT_RESULT"),
            ("what the evaluator wrote is not parsable JSON", "JSON 对象"),
            ("the JSON the evaluator wrote is not an object", "JSON 对象"),
            ("the evaluator did not report criterion", "metrics"),
            ("the evaluator ran for over 38s", "超时"),
            ("unknown failure", "检查脚本"),
        ]:
            with self.subTest(message=message):
                text = programs.evaluator_problem(message + ": private-user-output")
                self.assertIn(expected, text)
                self.assertNotIn("private-user-output", text)

    def test_baseline_error_has_a_stage(self):
        with patch.object(programs, "measure", side_effect=programs.ExperimentError("指标异常")):
            with self.assertRaisesRegex(programs.ExperimentError, "基线试跑失败。指标异常"):
                programs.probe({}, ["baseline", "script"])

    def test_invalid_canary_is_not_a_valid_measurement(self):
        with patch.object(programs, "measure", side_effect=[2, 2, 2]):
            with self.assertRaisesRegex(programs.ExperimentError, "valid=false"):
                programs.probe({}, ["baseline", "script"])
