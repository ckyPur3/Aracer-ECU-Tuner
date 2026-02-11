import { drizzle } from "drizzle-orm/node-postgres";
import { eq, desc } from "drizzle-orm";
import pg from "pg";
import {
  ecuProfiles,
  tuneSessions,
  telemetryLogs,
  tuneBackups,
  maintenanceLogs,
  deviceConnections,
  performanceMetrics,
  type InsertEcuProfile,
  type EcuProfile,
  type InsertTuneSession,
  type TuneSession,
  type InsertTelemetryLog,
  type TelemetryLog,
  type InsertTuneBackup,
  type TuneBackup,
  type InsertMaintenanceLog,
  type MaintenanceLog,
  type InsertDeviceConnection,
  type DeviceConnection,
  type InsertPerformanceMetric,
  type PerformanceMetric,
} from "@shared/schema";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool);

export interface IStorage {
  getEcuProfiles(): Promise<EcuProfile[]>;
  getEcuProfile(id: number): Promise<EcuProfile | undefined>;
  createEcuProfile(p: InsertEcuProfile): Promise<EcuProfile>;
  updateEcuProfile(id: number, p: Partial<InsertEcuProfile>): Promise<EcuProfile | undefined>;

  getTuneSessions(profileId: number): Promise<TuneSession[]>;
  getTuneSession(id: number): Promise<TuneSession | undefined>;
  createTuneSession(s: InsertTuneSession): Promise<TuneSession>;
  updateTuneSession(id: number, s: Partial<InsertTuneSession>): Promise<TuneSession | undefined>;

  getTelemetryLogs(profileId: number): Promise<TelemetryLog[]>;
  createTelemetryLog(l: InsertTelemetryLog): Promise<TelemetryLog>;

  getTuneBackups(profileId: number): Promise<TuneBackup[]>;
  createTuneBackup(b: InsertTuneBackup): Promise<TuneBackup>;
  getTuneBackup(id: number): Promise<TuneBackup | undefined>;

  getMaintenanceLogs(profileId: number): Promise<MaintenanceLog[]>;
  createMaintenanceLog(m: InsertMaintenanceLog): Promise<MaintenanceLog>;
  updateMaintenanceLog(id: number, m: Partial<InsertMaintenanceLog>): Promise<MaintenanceLog | undefined>;

  getDeviceConnections(): Promise<DeviceConnection[]>;
  createDeviceConnection(d: InsertDeviceConnection): Promise<DeviceConnection>;
  updateDeviceConnection(id: number, d: Partial<InsertDeviceConnection>): Promise<DeviceConnection | undefined>;

  getPerformanceMetrics(profileId: number): Promise<PerformanceMetric[]>;
  createPerformanceMetric(m: InsertPerformanceMetric): Promise<PerformanceMetric>;
}

export class DatabaseStorage implements IStorage {
  async getEcuProfiles(): Promise<EcuProfile[]> {
    return db.select().from(ecuProfiles).orderBy(desc(ecuProfiles.createdAt));
  }

  async getEcuProfile(id: number): Promise<EcuProfile | undefined> {
    const [row] = await db.select().from(ecuProfiles).where(eq(ecuProfiles.id, id));
    return row;
  }

  async createEcuProfile(p: InsertEcuProfile): Promise<EcuProfile> {
    const [row] = await db.insert(ecuProfiles).values(p).returning();
    return row;
  }

  async updateEcuProfile(id: number, p: Partial<InsertEcuProfile>): Promise<EcuProfile | undefined> {
    const [row] = await db.update(ecuProfiles).set(p).where(eq(ecuProfiles.id, id)).returning();
    return row;
  }

  async getTuneSessions(profileId: number): Promise<TuneSession[]> {
    return db.select().from(tuneSessions).where(eq(tuneSessions.profileId, profileId)).orderBy(desc(tuneSessions.createdAt));
  }

  async getTuneSession(id: number): Promise<TuneSession | undefined> {
    const [row] = await db.select().from(tuneSessions).where(eq(tuneSessions.id, id));
    return row;
  }

  async createTuneSession(s: InsertTuneSession): Promise<TuneSession> {
    const [row] = await db.insert(tuneSessions).values(s).returning();
    return row;
  }

  async updateTuneSession(id: number, s: Partial<InsertTuneSession>): Promise<TuneSession | undefined> {
    const [row] = await db.update(tuneSessions).set(s).where(eq(tuneSessions.id, id)).returning();
    return row;
  }

  async getTelemetryLogs(profileId: number): Promise<TelemetryLog[]> {
    return db.select().from(telemetryLogs).where(eq(telemetryLogs.profileId, profileId)).orderBy(desc(telemetryLogs.createdAt));
  }

  async createTelemetryLog(l: InsertTelemetryLog): Promise<TelemetryLog> {
    const [row] = await db.insert(telemetryLogs).values(l).returning();
    return row;
  }

  async getTuneBackups(profileId: number): Promise<TuneBackup[]> {
    return db.select().from(tuneBackups).where(eq(tuneBackups.profileId, profileId)).orderBy(desc(tuneBackups.createdAt));
  }

  async createTuneBackup(b: InsertTuneBackup): Promise<TuneBackup> {
    const [row] = await db.insert(tuneBackups).values(b).returning();
    return row;
  }

  async getTuneBackup(id: number): Promise<TuneBackup | undefined> {
    const [row] = await db.select().from(tuneBackups).where(eq(tuneBackups.id, id));
    return row;
  }

  async getMaintenanceLogs(profileId: number): Promise<MaintenanceLog[]> {
    return db.select().from(maintenanceLogs).where(eq(maintenanceLogs.profileId, profileId)).orderBy(desc(maintenanceLogs.createdAt));
  }

  async createMaintenanceLog(m: InsertMaintenanceLog): Promise<MaintenanceLog> {
    const [row] = await db.insert(maintenanceLogs).values(m).returning();
    return row;
  }

  async updateMaintenanceLog(id: number, m: Partial<InsertMaintenanceLog>): Promise<MaintenanceLog | undefined> {
    const [row] = await db.update(maintenanceLogs).set(m).where(eq(maintenanceLogs.id, id)).returning();
    return row;
  }

  async getDeviceConnections(): Promise<DeviceConnection[]> {
    return db.select().from(deviceConnections).orderBy(desc(deviceConnections.createdAt));
  }

  async createDeviceConnection(d: InsertDeviceConnection): Promise<DeviceConnection> {
    const [row] = await db.insert(deviceConnections).values(d).returning();
    return row;
  }

  async updateDeviceConnection(id: number, d: Partial<InsertDeviceConnection>): Promise<DeviceConnection | undefined> {
    const [row] = await db.update(deviceConnections).set(d).where(eq(deviceConnections.id, id)).returning();
    return row;
  }

  async getPerformanceMetrics(profileId: number): Promise<PerformanceMetric[]> {
    return db.select().from(performanceMetrics).where(eq(performanceMetrics.profileId, profileId)).orderBy(desc(performanceMetrics.createdAt));
  }

  async createPerformanceMetric(m: InsertPerformanceMetric): Promise<PerformanceMetric> {
    const [row] = await db.insert(performanceMetrics).values(m).returning();
    return row;
  }
}

export const storage = new DatabaseStorage();
