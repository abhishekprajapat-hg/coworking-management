export type MonitoringEvent = {
  name: string;
  severity: "info" | "warning" | "error" | "fatal";
  tags?: Record<string, string>;
  metadata?: Record<string, unknown>;
};

export type MonitoringProvider = {
  capture(event: MonitoringEvent): Promise<void>;
};

export class LoggingMonitoringProvider implements MonitoringProvider {
  async capture(event: MonitoringEvent): Promise<void> {
    if (event.severity === "fatal" || event.severity === "error") {
      console.error(JSON.stringify({ monitoring: event }));
      return;
    }
    console.info(JSON.stringify({ monitoring: event }));
  }
}
