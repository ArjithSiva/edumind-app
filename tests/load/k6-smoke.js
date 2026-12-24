import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  vus: 5,
  duration: "20s",
};

const BASE = __ENV.BASE_URL || "http://localhost:5000";

export default function () {
  const health = http.get(`${BASE}/api/health`);
  check(health, { "health 200": (r) => r.status === 200 });

  const docs = http.get(`${BASE}/api/docs`);
  check(docs, { "docs 200": (r) => r.status === 200 });

  sleep(1);
}
