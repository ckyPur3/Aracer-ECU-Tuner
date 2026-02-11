import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  EcuProfile,
  TuneSession,
  TelemetryLog,
  TuneBackup,
  MaintenanceLog,
  DeviceConnection,
  PerformanceMetric,
} from "@shared/schema";

async function api<T>(url: string, opts?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || "API error");
  }
  return res.json();
}

export function useSeed() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ profile: EcuProfile }>("/api/seed", { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profiles"] }),
  });
}

export function useProfiles() {
  return useQuery<EcuProfile[]>({ queryKey: ["profiles"], queryFn: () => api("/api/profiles") });
}

export function useProfile(id: number | null) {
  return useQuery<EcuProfile>({
    queryKey: ["profiles", id],
    queryFn: () => api(`/api/profiles/${id}`),
    enabled: id !== null,
  });
}

export function useCreateProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<EcuProfile>) => api<EcuProfile>("/api/profiles", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["profiles"] }),
  });
}

export function useTuneSessions(profileId: number | null) {
  return useQuery<TuneSession[]>({
    queryKey: ["sessions", profileId],
    queryFn: () => api(`/api/profiles/${profileId}/sessions`),
    enabled: profileId !== null,
  });
}

export function useCreateSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<TuneSession>) => api<TuneSession>("/api/sessions", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["sessions", v.profileId] }),
  });
}

export function useUpdateSession() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: Partial<TuneSession> & { id: number }) =>
      api<TuneSession>(`/api/sessions/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["sessions"] }),
  });
}

export function useTelemetryLogs(profileId: number | null) {
  return useQuery<TelemetryLog[]>({
    queryKey: ["telemetry", profileId],
    queryFn: () => api(`/api/profiles/${profileId}/telemetry`),
    enabled: profileId !== null,
  });
}

export function useCreateTelemetryLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<TelemetryLog>) => api<TelemetryLog>("/api/telemetry", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["telemetry", v.profileId] }),
  });
}

export function useBackups(profileId: number | null) {
  return useQuery<TuneBackup[]>({
    queryKey: ["backups", profileId],
    queryFn: () => api(`/api/profiles/${profileId}/backups`),
    enabled: profileId !== null,
  });
}

export function useCreateBackup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<TuneBackup>) => api<TuneBackup>("/api/backups", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["backups", v.profileId] }),
  });
}

export function useMaintenanceLogs(profileId: number | null) {
  return useQuery<MaintenanceLog[]>({
    queryKey: ["maintenance", profileId],
    queryFn: () => api(`/api/profiles/${profileId}/maintenance`),
    enabled: profileId !== null,
  });
}

export function useCreateMaintenanceLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<MaintenanceLog>) => api<MaintenanceLog>("/api/maintenance", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["maintenance", v.profileId] }),
  });
}

export function useUpdateMaintenanceLog() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: Partial<MaintenanceLog> & { id: number }) =>
      api<MaintenanceLog>(`/api/maintenance/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["maintenance"] }),
  });
}

export function useDeviceConnections() {
  return useQuery<DeviceConnection[]>({
    queryKey: ["connections"],
    queryFn: () => api("/api/connections"),
  });
}

export function useCreateDeviceConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<DeviceConnection>) => api<DeviceConnection>("/api/connections", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["connections"] }),
  });
}

export function useUpdateDeviceConnection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...data }: Partial<DeviceConnection> & { id: number }) =>
      api<DeviceConnection>(`/api/connections/${id}`, { method: "PATCH", body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["connections"] }),
  });
}

export function usePerformanceMetrics(profileId: number | null) {
  return useQuery<PerformanceMetric[]>({
    queryKey: ["metrics", profileId],
    queryFn: () => api(`/api/profiles/${profileId}/metrics`),
    enabled: profileId !== null,
  });
}

export function useCreatePerformanceMetric() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Partial<PerformanceMetric>) => api<PerformanceMetric>("/api/metrics", { method: "POST", body: JSON.stringify(data) }),
    onSuccess: (_d, v) => qc.invalidateQueries({ queryKey: ["metrics", v.profileId] }),
  });
}
