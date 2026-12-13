"""Run the browser suite and record unittest's results for CI."""
import json
from pathlib import Path
import sys
import unittest


class Result(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.passed = 0

    def addSuccess(self, test):
        super().addSuccess(test)
        self.passed += 1


class Runner(unittest.TextTestRunner):
    resultclass = Result

    def run(self, test):
        planned = test.countTestCases()
        result = super().run(test)
        report = {
            "suite": "chromium",
            "planned": planned,
            "executed": result.testsRun,
            "passed": result.passed,
            "failed": len(result.failures),
            "errors": len(result.errors),
            "skipped": len(result.skipped),
            "expectedFailures": len(result.expectedFailures),
            "unexpectedSuccesses": len(result.unexpectedSuccesses),
            "stopped": result.shouldStop,
            "success": result.wasSuccessful(),
        }
        try:
            report_path.write_text(json.dumps(report) + "\n", encoding="utf-8")
        except OSError as exc:
            # Missing output fails validation after a successful run. Keep unittest's exit code.
            print(f"Não foi possível gravar o resultado Chromium: {exc}", file=sys.stderr)
        return result


if __name__ == "__main__":
    report_path = Path(sys.argv[1])
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tests"))
    unittest.main(module="browser_test", argv=[sys.argv[0], "-v"], testRunner=Runner)
