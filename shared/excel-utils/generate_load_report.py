#!/usr/bin/env python3
"""Generates formatted 5-sheet Load Test Excel report from k6 summary JSON."""
import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
import openpyxl
from excel_helpers import STATUS_FILLS, add_bar_chart, auto_fit_columns, style_header_row


def generate_load_workbook(input_json: Path, output_xlsx: Path):
    executed = input_json.exists()
    raw = json.loads(input_json.read_text(encoding="utf-8")) if executed else {}
    metrics = raw.get("metrics", {})

    reqs = metrics.get("http_reqs", {}).get("values", {})
    dur = metrics.get("http_req_duration", {}).get("values", {})
    failed = metrics.get("http_req_failed", {}).get("values", {})
    data_recv = metrics.get("data_received", {}).get("values", {})
    data_sent = metrics.get("data_sent", {}).get("values", {})

    wb = openpyxl.Workbook()

    # Sheet 1: Load Test Summary
    s1 = wb.active
    s1.title = "Load Test Summary"
    s1.append(["VoiceFlow AI — k6 Baseline Load Test Summary", ""])
    style_header_row(s1, 1, 2)
    s1.append(["Generated At", datetime.now(timezone.utc).isoformat()])
    s1.append(["Execution Status", "Executed (k6)" if executed else "Not Executed (k6 unavailable / no target server)"])
    s1.append(["Virtual Users", 100])
    s1.append(["Sustained Duration", "1 minute (plus 15s ramp-up / 15s ramp-down)"])
    s1.append(["Total Requests", reqs.get("count", 0)])
    s1.append(["Requests Per Second (RPS)", round(reqs.get("rate", 0), 2)])
    s1.append(["Average Response Time (ms)", round(dur.get("avg", 0), 2)])
    s1.append(["Minimum Response Time (ms)", round(dur.get("min", 0), 2)])
    s1.append(["Maximum Response Time (ms)", round(dur.get("max", 0), 2)])
    s1.append(["Median Response Time (ms)", round(dur.get("med", 0), 2)])
    s1.append(["p90 Response Time (ms)", round(dur.get("p(90)", 0), 2)])
    s1.append(["p95 Response Time (ms)", round(dur.get("p(95)", 0), 2)])
    s1.append(["p99 Response Time (ms)", round(dur.get("p(99)", dur.get("max", 0)), 2)])
    s1.append(["Error Rate (%)", round(failed.get("rate", 0) * 100, 2)])
    s1.append(["Failed Requests", failed.get("fails", 0)])
    s1.append(["Successful Requests", max(0, reqs.get("count", 0) - failed.get("fails", 0))])
    s1.append(["Data Received (KB)", round(data_recv.get("count", 0) / 1024, 2)])
    s1.append(["Data Sent (KB)", round(data_sent.get("count", 0) / 1024, 2)])
    auto_fit_columns(s1)

    # Sheet 2: Endpoint Metrics
    s2 = wb.create_sheet("Endpoint Metrics")
    e_headers = ["Endpoint Metric", "Avg (ms)", "Min (ms)", "Median (ms)", "p90 (ms)", "p95 (ms)", "Max (ms)"]
    s2.append(e_headers)
    style_header_row(s2, 1, len(e_headers))
    endpoint_keys = [
        ("POST /api/auth/login", "endpoint_login_ms"),
        ("GET /api/users/dashboard", "endpoint_dashboard_ms"),
        ("GET /api/notes", "endpoint_get_notes_ms"),
        ("POST /api/notes", "endpoint_create_note_ms"),
        ("GET /api/search", "endpoint_search_ms"),
        ("GET /api/users/profile", "endpoint_profile_ms"),
        ("GET /api/reminders", "endpoint_reminders_ms"),
        ("POST /api/ai/summarize", "endpoint_ai_summary_ms"),
    ]
    for label, key in endpoint_keys:
        v = metrics.get(key, {}).get("values", {})
        s2.append([
            label,
            round(v.get("avg", 0), 2),
            round(v.get("min", 0), 2),
            round(v.get("med", 0), 2),
            round(v.get("p(90)", 0), 2),
            round(v.get("p(95)", 0), 2),
            round(v.get("max", 0), 2),
        ])
    s2.freeze_panes = "A2"
    add_bar_chart(s2, "Endpoint Avg Latency (ms)", 1, len(endpoint_keys) + 1, 1, 2, "I2")
    auto_fit_columns(s2)

    # Sheet 3: Response Time Distribution
    s3 = wb.create_sheet("Response Time Distribution")
    s3.append(["Percentile / Stat", "Duration (ms)"])
    style_header_row(s3, 1, 2)
    for lbl, k in [("Min", "min"), ("Median (p50)", "med"), ("Average", "avg"), ("p90", "p(90)"), ("p95", "p(95)"), ("Max", "max")]:
        s3.append([lbl, round(dur.get(k, 0), 2)])
    add_bar_chart(s3, "Response Time Distribution", 1, 7, 1, 2, "D2")
    auto_fit_columns(s3)

    # Sheet 4: Errors
    s4 = wb.create_sheet("Errors")
    s4.append(["Error Check", "Result"])
    style_header_row(s4, 1, 2)
    s4.append(["HTTP Failure Count", failed.get("fails", 0)])
    s4.append(["HTTP Failure Rate (%)", round(failed.get("rate", 0) * 100, 2)])
    s4.append(["Status", "Passed" if executed and failed.get("rate", 0) < 0.05 else ("Failed" if executed else "Not Executed")])
    auto_fit_columns(s4)

    # Sheet 5: Performance Analysis
    s5 = wb.create_sheet("Performance Analysis")
    s5.append(["Threshold / Recommendation", "Target", "Observed", "Status"])
    style_header_row(s5, 1, 4)
    p95_val = round(dur.get("p(95)", 0), 2)
    err_pct = round(failed.get("rate", 0) * 100, 2)
    s5.append(["p95 Response Time", "< 1500 ms", f"{p95_val} ms", "Passed" if executed and p95_val < 1500 else "Skipped"])
    s5.append(["Error Rate", "< 5.0%", f"{err_pct}%", "Passed" if executed and err_pct < 5.0 else "Skipped"])
    for r_idx in (2, 3):
        st = s5.cell(row=r_idx, column=4).value
        if st in STATUS_FILLS:
            s5.cell(row=r_idx, column=4).fill = STATUS_FILLS[st]
    auto_fit_columns(s5)

    output_xlsx.parent.mkdir(parents=True, exist_ok=True)
    wb.save(output_xlsx)
    print(f"Generated Load Test Excel report -> {output_xlsx}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    generate_load_workbook(Path(args.input), Path(args.output))
