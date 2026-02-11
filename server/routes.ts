import type { Express } from "express";
import { createServer, type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { storage } from "./storage";
import {
  insertEcuProfileSchema,
  insertTuneSessionSchema,
  insertTelemetryLogSchema,
  insertTuneBackupSchema,
  insertMaintenanceLogSchema,
  insertDeviceConnectionSchema,
  insertPerformanceMetricSchema,
} from "@shared/schema";

function coerceDates(obj: Record<string, any>, keys: string[]): Record<string, any> {
  const result = { ...obj };
  for (const key of keys) {
    if (key in result && result[key] !== null && result[key] !== undefined) {
      const d = new Date(result[key]);
      result[key] = isNaN(d.getTime()) ? null : d;
    }
  }
  return result;
}

export async function registerRoutes(
  httpServer: Server,
  app: Express,
): Promise<Server> {

  // ─── ECU profiles ───
  app.get("/api/profiles", async (_req, res) => {
    const rows = await storage.getEcuProfiles();
    res.json(rows);
  });

  app.get("/api/profiles/:id", async (req, res) => {
    const row = await storage.getEcuProfile(Number(req.params.id));
    if (!row) return res.status(404).json({ message: "Profile not found" });
    res.json(row);
  });

  app.post("/api/profiles", async (req, res) => {
    const parsed = insertEcuProfileSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const row = await storage.createEcuProfile(parsed.data);
    res.status(201).json(row);
  });

  app.patch("/api/profiles/:id", async (req, res) => {
    const row = await storage.updateEcuProfile(Number(req.params.id), req.body);
    if (!row) return res.status(404).json({ message: "Profile not found" });
    res.json(row);
  });

  // ─── Tune sessions ───
  app.get("/api/profiles/:profileId/sessions", async (req, res) => {
    const rows = await storage.getTuneSessions(Number(req.params.profileId));
    res.json(rows);
  });

  app.get("/api/sessions/:id", async (req, res) => {
    const row = await storage.getTuneSession(Number(req.params.id));
    if (!row) return res.status(404).json({ message: "Session not found" });
    res.json(row);
  });

  app.post("/api/sessions", async (req, res) => {
    const parsed = insertTuneSessionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const row = await storage.createTuneSession(parsed.data);
    res.status(201).json(row);
  });

  app.patch("/api/sessions/:id", async (req, res) => {
    const row = await storage.updateTuneSession(Number(req.params.id), req.body);
    if (!row) return res.status(404).json({ message: "Session not found" });
    res.json(row);
  });

  // ─── Telemetry logs ───
  app.get("/api/profiles/:profileId/telemetry", async (req, res) => {
    const rows = await storage.getTelemetryLogs(Number(req.params.profileId));
    res.json(rows);
  });

  app.post("/api/telemetry", async (req, res) => {
    const parsed = insertTelemetryLogSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const row = await storage.createTelemetryLog(parsed.data);
    res.status(201).json(row);
  });

  // ─── Tune backups ───
  app.get("/api/profiles/:profileId/backups", async (req, res) => {
    const rows = await storage.getTuneBackups(Number(req.params.profileId));
    res.json(rows);
  });

  app.post("/api/backups", async (req, res) => {
    const parsed = insertTuneBackupSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const row = await storage.createTuneBackup(parsed.data);
    res.status(201).json(row);
  });

  app.get("/api/backups/:id", async (req, res) => {
    const row = await storage.getTuneBackup(Number(req.params.id));
    if (!row) return res.status(404).json({ message: "Backup not found" });
    res.json(row);
  });

  // ─── Maintenance logs ───
  app.get("/api/profiles/:profileId/maintenance", async (req, res) => {
    const rows = await storage.getMaintenanceLogs(Number(req.params.profileId));
    res.json(rows);
  });

  app.post("/api/maintenance", async (req, res) => {
    const parsed = insertMaintenanceLogSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const row = await storage.createMaintenanceLog(parsed.data);
    res.status(201).json(row);
  });

  app.patch("/api/maintenance/:id", async (req, res) => {
    const body = coerceDates(req.body, ["completedAt", "dueAt"]);
    const row = await storage.updateMaintenanceLog(Number(req.params.id), body);
    if (!row) return res.status(404).json({ message: "Maintenance log not found" });
    res.json(row);
  });

  // ─── Device connections ───
  app.get("/api/connections", async (_req, res) => {
    const rows = await storage.getDeviceConnections();
    res.json(rows);
  });

  app.post("/api/connections", async (req, res) => {
    const parsed = insertDeviceConnectionSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const row = await storage.createDeviceConnection(parsed.data);
    res.status(201).json(row);
  });

  app.patch("/api/connections/:id", async (req, res) => {
    const body = coerceDates(req.body, ["lastConnectedAt"]);
    const row = await storage.updateDeviceConnection(Number(req.params.id), body);
    if (!row) return res.status(404).json({ message: "Connection not found" });
    res.json(row);
  });

  // ─── Performance metrics ───
  app.get("/api/profiles/:profileId/metrics", async (req, res) => {
    const rows = await storage.getPerformanceMetrics(Number(req.params.profileId));
    res.json(rows);
  });

  app.post("/api/metrics", async (req, res) => {
    const parsed = insertPerformanceMetricSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ message: parsed.error.message });
    const row = await storage.createPerformanceMetric(parsed.data);
    res.status(201).json(row);
  });

  // ─── Seed default profile ───
  app.post("/api/seed", async (_req, res) => {
    const existing = await storage.getEcuProfiles();
    if (existing.length > 0) {
      return res.json({ message: "Already seeded", profile: existing[0] });
    }

    const profile = await storage.createEcuProfile({
      name: "My GROM 125",
      vehicleModel: "HONDA MSX GROM 125 (2021-)",
      tableId: "02_10_10_03",
      vsca: "1.135.17.1",
      ecuName: "RC MiniX-82D4",
      serialNumber: "A60A190600FD82D4",
      funcCode: "0x000881EF",
      upgradeCode: "0x00088040",
      originalFunc: "0x000001AF",
      hardwareId: "36-B360-11SDAX0",
      wifiFirmwareVersion: "20240912",
      softwareVersion: "3.0.21",
      controlFileVersion: "202503204",
      isActive: true,
    });

    await storage.createDeviceConnection({
      profileId: profile.id,
      type: "bluetooth",
      deviceName: "RC MiniX-82D4",
      serviceUuid: "0000fff0-0000-1000-8000-00805f9b34fb",
      status: "disconnected",
    });

    await storage.createDeviceConnection({
      profileId: profile.id,
      type: "wifi",
      deviceName: "ARacer-82D4",
      ipAddress: "192.168.4.1",
      port: 8080,
      status: "disconnected",
    });

    await storage.createMaintenanceLog({
      profileId: profile.id,
      category: "engine",
      title: "Oil change",
      description: "Change engine oil every 3,000 km or 6 months for optimal performance.",
      priority: "normal",
      status: "pending",
    });

    await storage.createMaintenanceLog({
      profileId: profile.id,
      category: "air-filter",
      title: "Air filter inspection",
      description: "Inspect and clean/replace air filter to ensure proper airflow and prevent lean conditions.",
      priority: "normal",
      status: "pending",
    });

    await storage.createMaintenanceLog({
      profileId: profile.id,
      category: "spark-plug",
      title: "Spark plug check",
      description: "Check spark plug condition and gap; replace if electrode wear is visible or gap exceeds spec.",
      priority: "normal",
      status: "pending",
    });

    await storage.createMaintenanceLog({
      profileId: profile.id,
      category: "coolant",
      title: "Coolant level check",
      description: "Verify coolant level and condition; top up or flush if needed to prevent overheating.",
      priority: "high",
      status: "pending",
    });

    await storage.createMaintenanceLog({
      profileId: profile.id,
      category: "ecu",
      title: "ECU firmware update check",
      description: "Check ARacer for control file and firmware updates for best compatibility.",
      priority: "normal",
      status: "pending",
    });

    res.status(201).json({ message: "Seeded", profile });
  });

  // ─── WebSocket for real-time telemetry relay ───
  const wss = new WebSocketServer({ server: httpServer, path: "/ws/telemetry" });

  wss.on("connection", (ws) => {
    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw.toString());

        if (msg.type === "telemetry_frame") {
          wss.clients.forEach((client) => {
            if (client !== ws && client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify(msg));
            }
          });
        }

        if (msg.type === "bt_status" || msg.type === "wifi_status") {
          wss.clients.forEach((client) => {
            if (client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify(msg));
            }
          });
        }
      } catch {
        // ignore malformed messages
      }
    });

    ws.send(JSON.stringify({ type: "connected", message: "Telemetry WebSocket ready" }));
  });

  return httpServer;
}
