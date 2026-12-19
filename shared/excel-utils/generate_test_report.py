#!/usr/bin/env python3
"""Generates formatted 5-sheet E2E Excel report for Selenium or Appium test results."""
import argparse
import json
from pathlib import Path
import openpyxl
from openpyxl.formatting.rule import CellIsRule
from excel_helpers import STATUS_FILLS, add_bar_chart, auto_fit_columns, style_header_row


def generate_e2e_workbook(input_json: Path, output_xlsx: Path, suite_label: str):
    data = json.loads(input_json.read_text(encoding="utf-8"))
    summary = data.get("summary", {})
    results = data.get("results", [])
    mod_summary = data.get("moduleSummary", [])

    wb = openpyxl.Workbook()

    # Sheet 1: Test Summary
    s1 = wb.active
    s1.title = "Test Summary"
    s1.append([f"VoiceFlow AI — {suite_label} E2E Test Summary", ""])
    s1.append(["Generated At", data.get("generatedAt", "")])
    s1.append(["Base URL", data.get("baseUrl", data.get("platform", ""))])
    s1.append(["Total Test Cases", summary.get("total", 0)])
    s1.append(["Passed", summary.get("passed", 0)])
    s1.append(["Failed", summary.get("failed", 0)])
    s1.append(["Skipped", summary.get("skipped", 0)])
    s1.append(["Pass Percentage", f"{summary.get('passPct', 0)}%"])
    s1.append(["Failure Percentage", f"{summary.get('failPct', 0)}%"])
    s1.append(["Execution Duration (ms)", summary.get("durationMs", 0)])
    s1.append([])
    s1.append(["Status", "Count"])
    s1.append(["Passed", summary.get("passed", 0)])
    s1.append(["Failed", summary.get("failed", 0)])
    s1.append(["Skipped", summary.get("skipped", 0)])
    style_header_row(s1, 1, 2)
    style_header_row(s1, 12, 2)
    add_bar_chart(s1, f"{suite_label} Results", 12, 15, 1, 2, "D2")
    auto_fit_columns(s1)

    # Sheet 2: Test Case Details
    s2 = wb.create_sheet("Test Case Details")
    headers = [
        "Test Case ID", "Test Name", "Module", "Test Scenario", "Preconditions",
        "Test Steps", "Test Data", "Expected Result", "Actual Result", "Status",
        "Priority", "Severity", "Execution Time (ms)", "Remarks",
    ]
    s2.append(headers)
    style_header_row(s2, 1, len(headers))
    for r in results:
        s2.append([
            r.get("testCaseId"), r.get("testName"), r.get("module"), r.get("testScenario"),
            r.get("preconditions"), r.get("testSteps"), r.get("testData"),
            r.get("expectedResult"), r.get("actualResult"), r.get("status"),
            r.get("priority"), r.get("severity"), r.get("executionTimeMs"), r.get("remarks"),
        ])
        st = r.get("status", "Skipped")
        if st in STATUS_FILLS:
            s2.cell(row=s2.max_row, column=10).fill = STATUS_FILLS[st]

    s2.freeze_panes = "A2"
    s2.auto_filter.ref = f"A1:N{max(1, len(results) + 1)}"
    s2.conditional_formatting.add(
        f"J2:J{max(2, len(results) + 1)}",
        CellIsRule(operator="equal", formula=['"Passed"'], fill=STATUS_FILLS["Passed"]),
    )
    auto_fit_columns(s2)

    # Sheet 3: Module-wise Summary
    s3 = wb.create_sheet("Module-wise Summary")
    m_headers = ["Module", "Total", "Passed", "Failed", "Skipped", "Pass %"]
    s3.append(m_headers)
    style_header_row(s3, 1, len(m_headers))
    for m in mod_summary:
        s3.append([m["module"], m["total"], m["passed"], m["failed"], m["skipped"], m["passPct"]])
    s3.freeze_panes = "A2"
    s3.auto_filter.ref = f"A1:F{max(1, len(mod_summary) + 1)}"
    if mod_summary:
        add_bar_chart(s3, "Module-wise Passed", 1, len(mod_summary) + 1, 1, 3, "H2")
    auto_fit_columns(s3)

    # Sheet 4: Failed Tests
    s4 = wb.create_sheet("Failed Tests")
    f_headers = ["Test Case ID", "Module", "Test Name", "Actual Result", "Severity", "Remarks"]
    s4.append(f_headers)
    style_header_row(s4, 1, len(f_headers))
    failed_items = [r for r in results if r.get("status") == "Failed"]
    for r in failed_items:
        s4.append([r["testCaseId"], r["module"], r["testName"], r["actualResult"], r["severity"], r["remarks"]])
        s4.cell(row=s4.max_row, column=1).fill = STATUS_FILLS["Failed"]
    s4.freeze_panes = "A2"
    auto_fit_columns(s4)

    # Sheet 5: Execution Statistics
    s5 = wb.create_sheet("Execution Statistics")
    s5.append(["Execution Metric", "Value"])
    style_header_row(s5, 1, 2)
    s5.append(["Total Duration (seconds)", round(summary.get("durationMs", 0) / 1000, 2)])
    s5.append(["Total Modules Covered", len(mod_summary)])
    s5.append(["UI Reachable", str(data.get("uiReachable", data.get("appiumReachable", False)))])
    s5.append(["API Reachable", str(data.get("apiReachable", False))])
    auto_fit_columns(s5)

    output_xlsx.parent.mkdir(parents=True, exist_ok=True)
    wb.save(output_xlsx)
    print(f"Generated {suite_label} Excel workbook -> {output_xlsx}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--suite", default="E2E")
    args = parser.parse_args()
    generate_e2e_workbook(Path(args.input), Path(args.output), args.suite)
