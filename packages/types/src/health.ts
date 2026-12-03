/** Body of GET /api/v1/health. Produced by the API, read by the web app. */
export interface HealthReport {
  status: "ok" | "degraded";
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
  services: {
    api: "ok";
    database: {
      status: "ok" | "unavailable";
      latencyMs: number | null;
    };
  };
}