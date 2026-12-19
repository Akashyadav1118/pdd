"""Reusable openpyxl styling, auto-fit, conditional coloring, and chart helpers."""
import openpyxl
from openpyxl.chart import BarChart, Reference
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

HEADER_FILL = PatternFill(start_color="1E293B", end_color="1E293B", fill_type="solid")
HEADER_FONT = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
THIN_BORDER = Border(
    left=Side(style="thin", color="CBD5E1"),
    right=Side(style="thin", color="CBD5E1"),
    top=Side(style="thin", color="CBD5E1"),
    bottom=Side(style="thin", color="CBD5E1"),
)

STATUS_FILLS = {
    "Passed": PatternFill(start_color="DCFCE7", end_color="DCFCE7", fill_type="solid"),
    "Failed": PatternFill(start_color="FEE2E2", end_color="FEE2E2", fill_type="solid"),
    "Skipped": PatternFill(start_color="FEF9C3", end_color="FEF9C3", fill_type="solid"),
}

SEVERITY_FILLS = {
    "Critical": PatternFill(start_color="FCA5A5", end_color="FCA5A5", fill_type="solid"),
    "High": PatternFill(start_color="FDBA74", end_color="FDBA74", fill_type="solid"),
    "Medium": PatternFill(start_color="FDE047", end_color="FDE047", fill_type="solid"),
    "Low": PatternFill(start_color="BAE6FD", end_color="BAE6FD", fill_type="solid"),
    "Informational": PatternFill(start_color="E2E8F0", end_color="E2E8F0", fill_type="solid"),
}


def style_header_row(ws, row_idx: int, num_cols: int):
    for col in range(1, num_cols + 1):
        cell = ws.cell(row=row_idx, column=col)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
        cell.border = THIN_BORDER
    ws.row_dimensions[row_idx].height = 24


def auto_fit_columns(ws, max_width: int = 48):
    for column_cells in ws.columns:
        max_len = 0
        col_letter = openpyxl.utils.get_column_letter(column_cells[0].column)
        for cell in column_cells:
            val = str(cell.value or "")
            lines = val.splitlines() or [""]
            longest = max(len(line) for line in lines)
            if longest > max_len:
                max_len = longest
        ws.column_dimensions[col_letter].width = min(max(max_len + 4, 12), max_width)


def add_bar_chart(ws, title: str, min_row: int, max_row: int, cats_col: int, data_col: int, anchor: str):
    chart = BarChart()
    chart.type = "col"
    chart.style = 10
    chart.title = title
    data = Reference(ws, min_col=data_col, min_row=min_row, max_row=max_row)
    cats = Reference(ws, min_col=cats_col, min_row=min_row + 1, max_row=max_row)
    chart.add_data(data, titles_from_data=True)
    chart.set_categories(cats)
    chart.height = 10
    chart.width = 16
    ws.add_chart(chart, anchor)
