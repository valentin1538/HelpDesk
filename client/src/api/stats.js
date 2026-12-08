import http from './http.js';

// US10 — GET /api/stats/overview?period=7|30|90 (admin)
export async function getOverview(period) {
  const { data } = await http.get('/stats/overview', { params: { period } });
  return data;
}
