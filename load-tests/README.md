# Load Testing Suite — VoiceFlow AI (k6)

Baseline load test simulating **100 Virtual Users (VUs)** for **1 minute** sustained execution (plus 15s ramp-up and 15s ramp-down) across core API endpoints.

## Tested Endpoints
- `POST /api/auth/login`
- `GET /api/users/dashboard`
- `GET /api/notes`
- `POST /api/notes` (+ automatic cleanup via `DELETE /api/notes/:id/permanent`)
- `GET /api/search`
- `GET /api/users/profile`
- `GET /api/reminders`
- `POST /api/ai/summarize`

## Run Locally
```bash
TEST_API_URL=http://localhost:4000/api k6 run scripts/baseline-test.js --summary-export=reports/k6-summary.json
python3 ../shared/excel-utils/generate_load_report.py --input reports/k6-summary.json --output reports/load-test-report.xlsx
```
