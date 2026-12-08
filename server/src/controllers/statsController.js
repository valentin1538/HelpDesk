import * as statsService from '../services/statsService.js';

// GET /api/stats/overview?period=7|30|90 → 200 { period, totals, byStatus, byCategory, … }
export async function overview(req, res) {
  res.json(await statsService.getOverview({ period: req.query.period }));
}
