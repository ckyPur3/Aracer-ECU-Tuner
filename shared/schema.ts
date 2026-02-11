import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  varchar,
  integer,
  real,
  boolean,
  timestamp,
  jsonb,
  serial,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const ecuProfiles = pgTable("ecu_profiles", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  vehicleModel: text("vehicle_model").notNull(),
  tableId: text("table_id"),
  vsca: text("vsca"),
  ecuName: text("ecu_name"),
  serialNumber: text("serial_number"),
  funcCode: text("func_code"),
  upgradeCode: text("upgrade_code"),
  originalFunc: text("original_func"),
  hardwareId: text("hardware_id"),
  wifiFirmwareVersion: text("wifi_firmware_version"),
  softwareVersion: text("software_version"),
  controlFileVersion: text("control_file_version"),
  isActive: boolean("is_active").default(true),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertEcuProfileSchema = createInsertSchema(ecuProfiles).omit({
  id: true,
  createdAt: true,
});
export type InsertEcuProfile = z.infer<typeof insertEcuProfileSchema>;
export type EcuProfile = typeof ecuProfiles.$inferSelect;

export const tuneSessions = pgTable("tune_sessions", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id").notNull(),
  name: text("name").notNull(),
  preset: text("preset"),
  afrCruise: real("afr_cruise").notNull().default(14.7),
  afrWot: real("afr_wot").notNull().default(12.8),
  ignTrim: real("ign_trim").notNull().default(0),
  fuelTrim: real("fuel_trim").notNull().default(0),
  revLimit: integer("rev_limit").notNull().default(10200),
  tempProtect: real("temp_protect").notNull().default(0.6),
  notes: text("notes").array(),
  status: text("status").notNull().default("staged"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertTuneSessionSchema = createInsertSchema(tuneSessions).omit({
  id: true,
  createdAt: true,
});
export type InsertTuneSession = z.infer<typeof insertTuneSessionSchema>;
export type TuneSession = typeof tuneSessions.$inferSelect;

export const telemetryLogs = pgTable("telemetry_logs", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id").notNull(),
  sessionId: integer("session_id"),
  data: jsonb("data").notNull(),
  pointCount: integer("point_count").notNull().default(0),
  durationSec: integer("duration_sec").notNull().default(0),
  summary: jsonb("summary"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertTelemetryLogSchema = createInsertSchema(telemetryLogs).omit({
  id: true,
  createdAt: true,
});
export type InsertTelemetryLog = z.infer<typeof insertTelemetryLogSchema>;
export type TelemetryLog = typeof telemetryLogs.$inferSelect;

export const tuneBackups = pgTable("tune_backups", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id").notNull(),
  sessionId: integer("session_id"),
  label: text("label").notNull(),
  snapshot: jsonb("snapshot").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertTuneBackupSchema = createInsertSchema(tuneBackups).omit({
  id: true,
  createdAt: true,
});
export type InsertTuneBackup = z.infer<typeof insertTuneBackupSchema>;
export type TuneBackup = typeof tuneBackups.$inferSelect;

export const maintenanceLogs = pgTable("maintenance_logs", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id").notNull(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  description: text("description"),
  mileage: integer("mileage"),
  priority: text("priority").notNull().default("normal"),
  status: text("status").notNull().default("pending"),
  dueAt: timestamp("due_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertMaintenanceLogSchema = createInsertSchema(maintenanceLogs).omit({
  id: true,
  createdAt: true,
});
export type InsertMaintenanceLog = z.infer<typeof insertMaintenanceLogSchema>;
export type MaintenanceLog = typeof maintenanceLogs.$inferSelect;

export const deviceConnections = pgTable("device_connections", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id"),
  type: text("type").notNull(),
  deviceName: text("device_name"),
  deviceId: text("device_id"),
  serviceUuid: text("service_uuid"),
  ipAddress: text("ip_address"),
  port: integer("port"),
  status: text("status").notNull().default("disconnected"),
  lastConnectedAt: timestamp("last_connected_at"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertDeviceConnectionSchema = createInsertSchema(deviceConnections).omit({
  id: true,
  createdAt: true,
});
export type InsertDeviceConnection = z.infer<typeof insertDeviceConnectionSchema>;
export type DeviceConnection = typeof deviceConnections.$inferSelect;

export const performanceMetrics = pgTable("performance_metrics", {
  id: serial("id").primaryKey(),
  profileId: integer("profile_id").notNull(),
  metricType: text("metric_type").notNull(),
  value: real("value").notNull(),
  unit: text("unit"),
  context: jsonb("context"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPerformanceMetricSchema = createInsertSchema(performanceMetrics).omit({
  id: true,
  createdAt: true,
});
export type InsertPerformanceMetric = z.infer<typeof insertPerformanceMetricSchema>;
export type PerformanceMetric = typeof performanceMetrics.$inferSelect;
