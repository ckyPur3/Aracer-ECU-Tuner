import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Bluetooth,
  BluetoothSearching,
  Bolt,
  Car,
  Check,
  ChevronRight,
  Clock,
  CloudSun,
  Cpu,
  Download,
  Gauge,
  HardDrive,
  History,
  Info,
  Layers,
  Loader2,
  MapPin,
  MessageSquarePlus,
  Play,
  Plus,
  RefreshCcw,
  RotateCcw,
  Save,
  Settings,
  Shield,
  Signal,
  Sparkles,
  Square,
  Thermometer,
  Trash2,
  Upload,
  Wifi,
  WifiOff,
  Wrench,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Progress } from "@/components/ui/progress";
import { Toaster } from "sonner";
import { toast } from "sonner";
import {
  useSeed,
  useProfiles,
  useTuneSessions,
  useCreateSession,
  useUpdateSession,
  useBackups,
  useCreateBackup,
  useMaintenanceLogs,
  useCreateMaintenanceLog,
  useUpdateMaintenanceLog,
  useDeviceConnections,
  useUpdateDeviceConnection,
  useCreateTelemetryLog,
  usePerformanceMetrics,
  useCreatePerformanceMetric,
} from "@/hooks/use-api";
import { isBtAvailable, scanAndConnect, disconnect as btDisconnect, parseAracerFrame, type BtDevice, type BtStatus } from "@/lib/bluetooth";
import { connectWs, sendWsMessage, type WifiLink, type WsStatus } from "@/lib/wifi-socket";
import type { EcuProfile, MaintenanceLog, DeviceConnection, TuneSession, TuneBackup } from "@shared/schema";

type TelemetryPoint = {
  t: number;
  rpm: number;
  tps: number;
  map: number;
  iat: number;
  ect: number;
  afr: number;
  ign: number;
  inj: number;
  vbat: number;
  gear: number;
  wheelKph: number;
  slipPct: number;
};

type Preset = {
  id: string;
  name: string;
  intent: string;
  summary: string;
  targets: { afrCruise: number; afrWot: number; ignTrim: number; fuelTrim: number; revLimit: number; tempProtect: number };
};

type Issue = {
  id: string;
  severity: "info" | "warn" | "critical";
  title: string;
  detail: string;
  evidence: string;
  suggestedAction: string;
};

function clamp(n: number, min: number, max: number) { return Math.max(min, Math.min(max, n)); }
function fmt(n: number, d = 0) { return n.toFixed(d); }
function seededNoise(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function buildInitialSeries(): TelemetryPoint[] {
  const rand = seededNoise(42);
  const base: TelemetryPoint[] = [];
  let rpm = 1800, tps = 6, map = 38, iat = 32, ect = 74, afr = 14.6, ign = 16, inj = 3.2, vbat = 13.9, gear = 3, wheelKph = 42, slipPct = 1.2;
  for (let t = 0; t < 140; t++) {
    const pulse = Math.sin(t / 7) * 0.6 + Math.sin(t / 19) * 0.25;
    const accel = Math.max(0, Math.sin(t / 13) * 0.8);
    rpm = clamp(rpm + pulse * 120 + accel * 220 + (rand() - 0.5) * 55, 1200, 9800);
    tps = clamp(tps + accel * 8 + pulse * 2 + (rand() - 0.5) * 1.2, 0, 100);
    map = clamp(map + accel * 18 + pulse * 4 + (rand() - 0.5) * 1.5, 20, 105);
    wheelKph = clamp(wheelKph + accel * 3.2 + (rand() - 0.5) * 0.8, 0, 160);
    gear = wheelKph < 12 ? 1 : wheelKph < 28 ? 2 : wheelKph < 52 ? 3 : wheelKph < 78 ? 4 : 5;
    ect = clamp(ect + accel * 0.18 + (rand() - 0.5) * 0.05, 55, 108);
    iat = clamp(iat + accel * 0.22 + (rand() - 0.5) * 0.2, 10, 72);
    const lean = accel > 0.55 ? 0.55 : 0;
    afr = clamp(14.7 - accel * 2 + pulse * 0.12 + (rand() - 0.5) * 0.08 + lean, 11.2, 16.2);
    ign = clamp(18 - accel * 6 + pulse * 0.7 + (rand() - 0.5) * 0.35, 6, 36);
    inj = clamp(3.1 + accel * 3.2 + pulse * 0.2 + (rand() - 0.5) * 0.15, 1.8, 12);
    vbat = clamp(13.9 + pulse * 0.05 + (rand() - 0.5) * 0.06, 12.1, 14.8);
    slipPct = clamp(slipPct + accel * 0.85 + (rand() - 0.5) * 0.4, 0, 14);
    base.push({ t, rpm, tps, map, iat, ect, afr, ign, inj, vbat, gear, wheelKph, slipPct });
  }
  return base;
}

function computeIssues(series: TelemetryPoint[]): Issue[] {
  const last = series[series.length - 1];
  const win = series.slice(-28);
  const wot = win.filter((p) => p.tps > 60);
  const lean = wot.filter((p) => p.afr > 13.2).length;
  const rich = wot.filter((p) => p.afr < 11.6).length;
  const ectMax = Math.max(...win.map((p) => p.ect));
  const iatMax = Math.max(...win.map((p) => p.iat));
  const vbatMin = Math.min(...win.map((p) => p.vbat));
  const slipMax = Math.max(...win.map((p) => p.slipPct));
  const issues: Issue[] = [];

  if (lean >= 6) issues.push({ id: "afr-lean-load", severity: "critical", title: "Lean under load detected", detail: "AFR trending lean during high TPS. Risk of elevated EGT and knock.", evidence: `AFR ${fmt(last.afr, 2)} | WOT lean: ${lean}/${wot.length}`, suggestedAction: "Add fuel in affected load cells, verify fuel pressure, reduce ignition advance." });
  else if (rich >= 7) issues.push({ id: "afr-rich-load", severity: "warn", title: "Rich under load", detail: "AFR is on the rich side at high TPS. May reduce power and wash oil film.", evidence: `WOT rich: ${rich}/${wot.length}`, suggestedAction: "Reduce fuel slightly in high TPS/MAP cells, monitor ECT/IAT." });
  if (ectMax > 103) issues.push({ id: "ect-high", severity: "critical", title: "Coolant temperature high", detail: "ECT exceeded safe threshold. Prioritize protection.", evidence: `Max ECT: ${fmt(ectMax, 1)}°C`, suggestedAction: "Enable temp-based ignition protection, verify cooling system." });
  else if (ectMax > 96) issues.push({ id: "ect-warm", severity: "warn", title: "Coolant temperature rising", detail: "ECT trending warm.", evidence: `Max ECT: ${fmt(ectMax, 1)}°C`, suggestedAction: "Add soft temp protection ramp." });
  if (iatMax > 58) issues.push({ id: "iat-high", severity: "warn", title: "Intake air temp high", detail: "IAT reaching levels where knock margin drops.", evidence: `Max IAT: ${fmt(iatMax, 1)}°C`, suggestedAction: "Use IAT-based ignition correction, consider richer targets." });
  if (vbatMin < 12.6) issues.push({ id: "vbat-low", severity: "warn", title: "Battery voltage low", detail: "Low voltage affects injector deadtime and coil energy.", evidence: `Min VBAT: ${fmt(vbatMin, 2)}V`, suggestedAction: "Check charging system and compensate injector deadtime." });
  if (slipMax > 8.5) issues.push({ id: "slip-high", severity: "info", title: "Wheel slip observed", detail: "Slip spikes can distort acceleration-based learning.", evidence: `Max slip: ${fmt(slipMax, 1)}%`, suggestedAction: "Filter learning during slip events." });
  if (issues.length === 0) issues.push({ id: "stable", severity: "info", title: "Signals look stable", detail: "No high-risk patterns detected.", evidence: `ECT ${fmt(last.ect, 1)}°C | IAT ${fmt(last.iat, 1)}°C | AFR ${fmt(last.afr, 2)}`, suggestedAction: "Continue logging and refine small areas." });
  return issues;
}

function makePresets(): Preset[] {
  return [
    { id: "reliability", name: "Reliability / Daily", intent: "reliability", summary: "Conservative ignition, richer WOT targets, stronger temp protection.", targets: { afrCruise: 14.5, afrWot: 12.4, ignTrim: -1, fuelTrim: 2, revLimit: 9800, tempProtect: 1 } },
    { id: "balanced", name: "Balanced", intent: "balanced", summary: "Smooth drivability, moderate WOT enrichment.", targets: { afrCruise: 14.7, afrWot: 12.8, ignTrim: 0, fuelTrim: 0, revLimit: 10200, tempProtect: 0.6 } },
    { id: "performance", name: "Performance (track)", intent: "performance", summary: "Sharper response, higher limits; requires good fuel + cooling.", targets: { afrCruise: 14.9, afrWot: 13.0, ignTrim: 1, fuelTrim: -1, revLimit: 11000, tempProtect: 0.4 } },
    { id: "wet", name: "Wet / Low traction", intent: "wet", summary: "Softer torque delivery, tighter slip filtering.", targets: { afrCruise: 14.7, afrWot: 12.7, ignTrim: -1, fuelTrim: 1, revLimit: 10200, tempProtect: 0.7 } },
    { id: "hot", name: "Hot weather", intent: "hot", summary: "IAT/ECT-aware protection; richer under high temps.", targets: { afrCruise: 14.6, afrWot: 12.5, ignTrim: -1, fuelTrim: 2, revLimit: 10200, tempProtect: 0.9 } },
    { id: "cold", name: "Cold weather", intent: "cold", summary: "Sharper response with sensible warm-up smoothing.", targets: { afrCruise: 14.8, afrWot: 12.9, ignTrim: 0, fuelTrim: 0, revLimit: 10500, tempProtect: 0.6 } },
  ];
}

function SeverityBadge({ s }: { s: Issue["severity"] }) {
  const map = {
    info: { label: "Info", cls: "bg-secondary text-secondary-foreground border border-card-border" },
    warn: { label: "Watch", cls: "bg-[hsl(var(--chart-4)/0.14)] text-[hsl(var(--chart-4))] border border-[hsl(var(--chart-4)/0.28)]" },
    critical: { label: "Critical", cls: "bg-[hsl(var(--destructive)/0.16)] text-[hsl(var(--destructive-foreground))] border border-[hsl(var(--destructive)/0.35)]" },
  } as const;
  return (
    <span data-testid={`badge-severity-${s}`} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${map[s].cls}`}>
      {s === "critical" ? <AlertTriangle className="h-3.5 w-3.5" /> : s === "warn" ? <Info className="h-3.5 w-3.5" /> : <BadgeCheck className="h-3.5 w-3.5" />}
      {map[s].label}
    </span>
  );
}

function Kpi({ label, value, unit, icon }: { label: string; value: string; unit?: string; icon: React.ReactNode }) {
  const tid = label.toLowerCase().replaceAll(" ", "-");
  return (
    <div className="glass rounded-xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-[hsl(var(--muted-foreground))]" data-testid={`text-kpi-label-${tid}`}>{label}</div>
          <div className="mt-2 flex items-end gap-2">
            <div className="font-display text-2xl tracking-tight" data-testid={`text-kpi-value-${tid}`}>{value}</div>
            {unit && <div className="pb-1 text-xs text-[hsl(var(--muted-foreground))]">{unit}</div>}
          </div>
        </div>
        <div className="rounded-lg border border-card-border bg-[hsl(var(--card)/0.35)] p-2 text-[hsl(var(--primary))]">{icon}</div>
      </div>
    </div>
  );
}

function ChartCard({ title, subtitle, series, dataKey, color, yDomain }: { title: string; subtitle: string; series: TelemetryPoint[]; dataKey: keyof TelemetryPoint; color: string; yDomain?: [number, number] }) {
  const data = useMemo(() => series.map((p) => ({ ...p, time: p.t })), [series]);
  const tid = title.toLowerCase().replaceAll(" ", "-");
  return (
    <Card className="glass overflow-hidden rounded-2xl">
      <div className="border-b border-card-border px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-display text-sm" data-testid={`text-chart-title-${tid}`}>{title}</div>
            <div className="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]">{subtitle}</div>
          </div>
          <div className="text-xs text-[hsl(var(--muted-foreground))]">last {series.length}s</div>
        </div>
      </div>
      <div className="h-[220px] px-2 py-3">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 6, right: 10, left: -6, bottom: 4 }}>
            <defs>
              <linearGradient id={`grad-${String(dataKey)}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.32} />
                <stop offset="100%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="hsl(var(--border)/0.35)" vertical={false} />
            <XAxis dataKey="time" tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} axisLine={false} tickLine={false} />
            <YAxis domain={yDomain} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }} axisLine={false} tickLine={false} width={36} />
            <RechartsTooltip contentStyle={{ background: "hsl(220 30% 10% / 0.85)", border: "1px solid hsl(220 16% 22% / 0.9)", borderRadius: 12, boxShadow: "0 18px 40px -30px rgba(0,0,0,.9)", color: "hsl(210 25% 92%)" }} labelStyle={{ color: "hsl(215 12% 70%)" }} formatter={(v: any) => [typeof v === "number" ? fmt(v, 2) : v, String(dataKey).toUpperCase()]} />
            <Area type="monotone" dataKey={String(dataKey)} stroke={color} strokeWidth={2} fill={`url(#grad-${String(dataKey)})`} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function IssueList({ issues, onApplyAction }: { issues: Issue[]; onApplyAction: (issue: Issue) => void }) {
  return (
    <div className="space-y-3">
      {issues.map((it) => (
        <div key={it.id} className="glass rounded-2xl p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge s={it.severity} />
                <div className="font-display text-sm" data-testid={`text-issue-title-${it.id}`}>{it.title}</div>
              </div>
              <div className="mt-2 text-sm text-[hsl(var(--muted-foreground))]">{it.detail}</div>
              <div className="mt-2 rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2 text-xs text-[hsl(var(--muted-foreground))]">{it.evidence}</div>
              <div className="mt-3 text-sm"><span className="text-[hsl(var(--muted-foreground))]">Suggested: </span>{it.suggestedAction}</div>
            </div>
            <Button data-testid={`button-apply-issue-${it.id}`} variant="secondary" onClick={() => onApplyAction(it)} className="shrink-0">
              <Sparkles className="mr-2 h-4 w-4" />Apply
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function TuneSlider({ label, value, min, max, step, onChange, unit, testId }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; unit?: string; testId: string }) {
  return (
    <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-[hsl(var(--muted-foreground))]" data-testid={`text-${testId}-label`}>{label}</div>
          <div className="mt-1 font-display text-sm" data-testid={`text-${testId}-value`}>{fmt(value, step < 1 ? 2 : 0)}{unit ? ` ${unit}` : ""}</div>
        </div>
        <Tooltip><TooltipTrigger asChild><button type="button" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-card-border bg-[hsl(var(--card)/0.35)] text-[hsl(var(--muted-foreground))] transition hover:text-foreground hover:bg-[hsl(var(--card)/0.55)]" data-testid={`button-${testId}-info`}><Info className="h-4 w-4" /></button></TooltipTrigger><TooltipContent><div className="max-w-[240px] text-xs">Staged setting. Maps to a table/cell region — must be validated before flashing.</div></TooltipContent></Tooltip>
      </div>
      <div className="mt-3"><Slider data-testid={`slider-${testId}`} value={[value]} min={min} max={max} step={step} onValueChange={(v) => onChange(v[0] ?? value)} /></div>
    </div>
  );
}

function EcuInfoPanel({ profile }: { profile: EcuProfile }) {
  const rows = [
    { k: "Vehicle", v: profile.vehicleModel },
    { k: "Table ID", v: profile.tableId },
    { k: "V.S.C.A", v: profile.vsca },
    { k: "ECU Name", v: profile.ecuName },
    { k: "Serial Number", v: profile.serialNumber },
    { k: "Func. Code", v: profile.funcCode },
    { k: "Upgrade Code", v: profile.upgradeCode },
    { k: "Original Func.", v: profile.originalFunc },
    { k: "Hardware ID", v: profile.hardwareId },
    { k: "Wi-Fi Firmware", v: profile.wifiFirmwareVersion },
    { k: "Software Ver", v: profile.softwareVersion },
    { k: "Control File", v: profile.controlFileVersion },
  ].filter((r) => r.v);

  return (
    <Card className="glass rounded-2xl p-4">
      <div className="flex items-center gap-2 mb-3">
        <Cpu className="h-4 w-4 text-[hsl(var(--primary))]" />
        <div className="font-display text-sm" data-testid="text-ecu-info-title">ECU Profile</div>
      </div>
      <div className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.k} className="flex items-center justify-between rounded-lg border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2 text-sm" data-testid={`row-ecu-${r.k.toLowerCase().replaceAll(" ", "-").replaceAll(".", "")}`}>
            <span className="text-[hsl(var(--muted-foreground))]">{r.k}</span>
            <span className="font-mono text-xs text-foreground">{r.v}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}

function AddMaintenanceDialog({ open, onOpenChange, onAdd }: { open: boolean; onOpenChange: (v: boolean) => void; onAdd: (data: { title: string; description: string; category: string; priority: string; mileage: number | null }) => void }) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("engine");
  const [priority, setPriority] = useState("normal");
  const [mileage, setMileage] = useState("");

  const handleSubmit = () => {
    if (!title.trim()) { toast("Title is required"); return; }
    onAdd({ title: title.trim(), description: description.trim(), category, priority, mileage: mileage ? parseInt(mileage) : null });
    setTitle(""); setDescription(""); setCategory("engine"); setPriority("normal"); setMileage("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass border-card-border">
        <DialogHeader>
          <DialogTitle className="font-display">Add Maintenance Item</DialogTitle>
          <DialogDescription>Track a new maintenance task for your ECU or vehicle.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <Label htmlFor="maint-title">Title</Label>
            <Input id="maint-title" data-testid="input-maint-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Chain adjustment" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="maint-desc">Description</Label>
            <Textarea id="maint-desc" data-testid="input-maint-desc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Optional details..." rows={2} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger data-testid="select-maint-category"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="engine">Engine</SelectItem>
                  <SelectItem value="air-filter">Air Filter</SelectItem>
                  <SelectItem value="spark-plug">Spark Plug</SelectItem>
                  <SelectItem value="coolant">Coolant</SelectItem>
                  <SelectItem value="ecu">ECU</SelectItem>
                  <SelectItem value="chain">Chain/Sprocket</SelectItem>
                  <SelectItem value="brakes">Brakes</SelectItem>
                  <SelectItem value="tires">Tires</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger data-testid="select-maint-priority"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="critical">Critical</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="maint-mileage">Mileage (km, optional)</Label>
            <Input id="maint-mileage" data-testid="input-maint-mileage" type="number" value={mileage} onChange={(e) => setMileage(e.target.value)} placeholder="e.g. 12500" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)} data-testid="button-maint-cancel">Cancel</Button>
          <Button onClick={handleSubmit} data-testid="button-maint-submit" className="ring-glow"><Plus className="mr-2 h-4 w-4" />Add item</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function MaintenancePanel({ logs, onComplete, onAddClick }: { logs: MaintenanceLog[]; onComplete: (id: number) => void; onAddClick: () => void }) {
  const [showCompleted, setShowCompleted] = useState(false);
  const pending = logs.filter((m) => m.status !== "completed");
  const completed = logs.filter((m) => m.status === "completed");
  const displayed = showCompleted ? logs : pending;
  const completionPct = logs.length > 0 ? Math.round((completed.length / logs.length) * 100) : 0;

  const priorityColor = (p: string) => {
    if (p === "high") return "text-[hsl(var(--chart-4))]";
    if (p === "critical") return "text-[hsl(var(--destructive))]";
    return "text-[hsl(var(--muted-foreground))]";
  };

  return (
    <Card className="glass rounded-2xl p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <Wrench className="h-4 w-4 text-[hsl(var(--primary))]" />
          <div className="font-display text-sm" data-testid="text-maintenance-title">Maintenance & Performance</div>
          <Badge className="border border-card-border bg-secondary text-xs">{pending.length} pending</Badge>
        </div>
        <Button data-testid="button-add-maintenance" variant="secondary" size="sm" onClick={onAddClick}>
          <Plus className="mr-1 h-3.5 w-3.5" />Add
        </Button>
      </div>

      {logs.length > 0 && (
        <div className="mb-3 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[hsl(var(--muted-foreground))]">
            <span>{completed.length} of {logs.length} completed</span>
            <span>{completionPct}%</span>
          </div>
          <Progress value={completionPct} className="h-1.5" data-testid="progress-maintenance" />
        </div>
      )}

      {logs.length > 1 && completed.length > 0 && (
        <div className="mb-3 flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => setShowCompleted(!showCompleted)} data-testid="button-toggle-completed" className="text-xs">
            {showCompleted ? "Hide completed" : `Show completed (${completed.length})`}
          </Button>
        </div>
      )}

      <div className="space-y-2">
        <AnimatePresence initial={false}>
          {displayed.map((m) => (
            <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.2 }} className={`flex items-start gap-3 rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3 ${m.status === "completed" ? "opacity-60" : ""}`} data-testid={`row-maintenance-${m.id}`}>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <span className={`text-xs font-medium ${priorityColor(m.priority)}`}>{m.priority.toUpperCase()}</span>
                  <span className={`font-display text-sm ${m.status === "completed" ? "line-through" : ""}`}>{m.title}</span>
                  {m.status === "completed" && <Check className="h-3.5 w-3.5 text-[hsl(var(--chart-3))]" />}
                </div>
                {m.description && <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">{m.description}</div>}
                <div className="mt-1 flex items-center gap-3 text-xs text-[hsl(var(--muted-foreground))]">
                  <span>Category: {m.category}</span>
                  {m.mileage && <span>@ {m.mileage.toLocaleString()} km</span>}
                  {m.completedAt && <span>Done: {new Date(m.completedAt).toLocaleDateString()}</span>}
                </div>
              </div>
              {m.status !== "completed" && (
                <Button data-testid={`button-complete-maintenance-${m.id}`} variant="secondary" size="sm" onClick={() => onComplete(m.id)}>
                  <Check className="mr-1 h-3.5 w-3.5" />Done
                </Button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        {displayed.length === 0 && <div className="py-6 text-center text-sm text-[hsl(var(--muted-foreground))]">{showCompleted ? "No maintenance items yet." : "All caught up! No pending items."}</div>}
      </div>
    </Card>
  );
}

function DevicePanel({
  connections,
  btStatus,
  wsStatus,
  onBtConnect,
  onBtDisconnect,
  onWsConnect,
  onWsDisconnect,
  btDeviceName,
}: {
  connections: DeviceConnection[];
  btStatus: BtStatus;
  wsStatus: WsStatus;
  onBtConnect: () => void;
  onBtDisconnect: () => void;
  onWsConnect: () => void;
  onWsDisconnect: () => void;
  btDeviceName: string | null;
}) {
  const btConn = connections.find((c) => c.type === "bluetooth");
  const wifiConn = connections.find((c) => c.type === "wifi");

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="glass rounded-2xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Bluetooth className="h-4 w-4 text-[hsl(var(--primary))]" />
              <div className="font-display text-sm" data-testid="text-bt-title">Bluetooth (Web BLE)</div>
            </div>
            <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
              {isBtAvailable()
                ? "Web Bluetooth available. Tap scan to pair with your ARacer ECU."
                : "Web Bluetooth not supported in this browser. Use Chrome on desktop or Android."}
            </div>
          </div>
          <Badge className={`border border-card-border ${btStatus === "connected" ? "bg-[hsl(var(--chart-3)/0.16)] text-[hsl(var(--chart-3))]" : "bg-secondary"}`} data-testid="badge-bt-status">
            {btStatus}
          </Badge>
        </div>

        <div className="mt-3 space-y-2">
          {btConn && (
            <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3 text-xs text-[hsl(var(--muted-foreground))]">
              <div>UUID: <span className="font-mono text-foreground">{btConn.serviceUuid || "—"}</span></div>
              <div>Device: <span className="text-foreground">{btDeviceName || btConn.deviceName || "—"}</span></div>
            </div>
          )}

          <div className="flex gap-2">
            {btStatus !== "connected" ? (
              <Button data-testid="button-bt-scan" onClick={onBtConnect} disabled={!isBtAvailable() || btStatus === "scanning"} variant="secondary">
                {btStatus === "scanning" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <BluetoothSearching className="mr-2 h-4 w-4" />}
                Scan & pair
              </Button>
            ) : (
              <Button data-testid="button-bt-disconnect" onClick={onBtDisconnect} variant="secondary">
                <Square className="mr-2 h-4 w-4" />Disconnect
              </Button>
            )}
          </div>
        </div>
      </Card>

      <Card className="glass rounded-2xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-[hsl(var(--primary))]" />
              <div className="font-display text-sm" data-testid="text-wifi-title">Wi-Fi (WebSocket)</div>
            </div>
            <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">
              Real-time telemetry relay via WebSocket. Connect to receive/broadcast frames.
            </div>
          </div>
          <Badge className={`border border-card-border ${wsStatus === "connected" ? "bg-[hsl(var(--chart-3)/0.16)] text-[hsl(var(--chart-3))]" : "bg-secondary"}`} data-testid="badge-ws-status">
            {wsStatus}
          </Badge>
        </div>

        <div className="mt-3 space-y-2">
          {wifiConn && (
            <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3 text-xs text-[hsl(var(--muted-foreground))]">
              <div>Target: <span className="font-mono text-foreground">{wifiConn.ipAddress || "—"}:{wifiConn.port || "—"}</span></div>
              <div>Device: <span className="text-foreground">{wifiConn.deviceName || "—"}</span></div>
            </div>
          )}

          <div className="flex gap-2">
            {wsStatus !== "connected" ? (
              <Button data-testid="button-ws-connect" onClick={onWsConnect} variant="secondary" disabled={wsStatus === "connecting"}>
                {wsStatus === "connecting" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Signal className="mr-2 h-4 w-4" />}
                Connect
              </Button>
            ) : (
              <Button data-testid="button-ws-disconnect" onClick={onWsDisconnect} variant="secondary">
                <WifiOff className="mr-2 h-4 w-4" />Disconnect
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function TuneLab() {
  const seed = useSeed();
  const { data: profiles, isLoading: profilesLoading } = useProfiles();
  const profile = profiles?.[0] ?? null;
  const profileId = profile?.id ?? null;
  const { data: sessions } = useTuneSessions(profileId);
  const { data: backupsData } = useBackups(profileId);
  const { data: maintenanceData } = useMaintenanceLogs(profileId);
  const { data: connectionsData } = useDeviceConnections();
  const { data: metricsData } = usePerformanceMetrics(profileId);
  const createSession = useCreateSession();
  const updateSession = useUpdateSession();
  const createBackup = useCreateBackup();
  const createMaintenance = useCreateMaintenanceLog();
  const updateMaintenance = useUpdateMaintenanceLog();
  const updateConnection = useUpdateDeviceConnection();
  const createTelemetryLog = useCreateTelemetryLog();
  const createMetric = useCreatePerformanceMetric();

  useEffect(() => {
    if (!profilesLoading && (!profiles || profiles.length === 0)) {
      seed.mutate();
    }
  }, [profilesLoading, profiles]);

  const [streaming, setStreaming] = useState(false);
  const [series, setSeries] = useState<TelemetryPoint[]>(() => buildInitialSeries());
  const [autoBackup, setAutoBackup] = useState(true);
  const [showAddMaintenance, setShowAddMaintenance] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState<{ type: "backup"; backup: TuneBackup } | { type: "session"; session: TuneSession } | null>(null);
  const [noteInput, setNoteInput] = useState("");

  const presets = useMemo(() => makePresets(), []);
  const [selectedPresetId, setSelectedPresetId] = useState("balanced");
  const preset = useMemo(() => presets.find((p) => p.id === selectedPresetId) ?? presets[1], [presets, selectedPresetId]);

  const [afrCruise, setAfrCruise] = useState(14.7);
  const [afrWot, setAfrWot] = useState(12.8);
  const [ignTrim, setIgnTrim] = useState(0);
  const [fuelTrim, setFuelTrim] = useState(0);
  const [revLimit, setRevLimit] = useState(10200);
  const [tempProtect, setTempProtect] = useState(0.6);
  const [sessionNotes, setSessionNotes] = useState<string[]>(["Baseline imported (simulated).", "Warm-up: verify ECT sensor calibration."]);

  const [btStatus, setBtStatus] = useState<BtStatus>(() => isBtAvailable() ? "idle" : "unavailable");
  const [btDeviceName, setBtDeviceName] = useState<string | null>(null);
  const btDeviceRef = useRef<BtDevice | null>(null);
  const [wsStatus, setWsStatus] = useState<WsStatus>("disconnected");
  const wsLinkRef = useRef<WifiLink | null>(null);

  const last = series[series.length - 1];
  const issues = useMemo(() => computeIssues(series), [series]);
  const chartWindow = useMemo(() => series.slice(-60), [series]);

  useEffect(() => {
    if (!preset) return;
    setAfrCruise(preset.targets.afrCruise);
    setAfrWot(preset.targets.afrWot);
    setIgnTrim(preset.targets.ignTrim);
    setFuelTrim(preset.targets.fuelTrim);
    setRevLimit(preset.targets.revLimit);
    setTempProtect(preset.targets.tempProtect);
  }, [preset?.id]);

  useEffect(() => {
    if (!streaming) return;
    const rand = seededNoise(Date.now() % 100000);
    const id = window.setInterval(() => {
      setSeries((prev) => {
        const p = prev[prev.length - 1];
        const t = (p?.t ?? 0) + 1;
        const accel = clamp((Math.sin(t / 9) + 1) / 2, 0, 1);
        const pulse = Math.sin(t / 5) * 0.45 + Math.sin(t / 17) * 0.25;
        const rpm = clamp(p.rpm + pulse * 130 + accel * 240 + (rand() - 0.5) * 70, 1200, 11500);
        const tps = clamp(p.tps + accel * 9 + pulse * 1.4 + (rand() - 0.5) * 1.3, 0, 100);
        const map = clamp(p.map + accel * 18 + pulse * 3.4 + (rand() - 0.5) * 1.8, 20, 105);
        const wheelKph = clamp(p.wheelKph + accel * 3.4 + (rand() - 0.5) * 0.9, 0, 170);
        const gear = wheelKph < 12 ? 1 : wheelKph < 28 ? 2 : wheelKph < 52 ? 3 : wheelKph < 78 ? 4 : 5;
        const ect = clamp(p.ect + accel * 0.22 + (rand() - 0.5) * 0.06, 55, 112);
        const iat = clamp(p.iat + accel * 0.25 + (rand() - 0.5) * 0.25, 10, 76);
        const lean = accel > 0.6 ? 0.5 : 0;
        const afr = clamp(14.7 - accel * 2.05 + pulse * 0.12 + (rand() - 0.5) * 0.08 + lean, 11.0, 16.4);
        const ign = clamp(18 - accel * 6 + pulse * 0.7 + (rand() - 0.5) * 0.35, 4, 36);
        const inj = clamp(3.1 + accel * 3.5 + pulse * 0.2 + (rand() - 0.5) * 0.16, 1.7, 14);
        const vbat = clamp(13.8 + pulse * 0.05 + (rand() - 0.5) * 0.07, 12.1, 14.8);
        const slipPct = clamp(p.slipPct + accel * 0.9 + (rand() - 0.5) * 0.45, 0, 16);
        const next: TelemetryPoint = { t, rpm, tps, map, iat, ect, afr, ign, inj, vbat, gear, wheelKph, slipPct };

        if (wsLinkRef.current?.ws.readyState === WebSocket.OPEN) {
          sendWsMessage(wsLinkRef.current, { type: "telemetry_frame", data: next });
        }

        return [...prev, next].slice(-260);
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [streaming]);

  const onBtConnect = useCallback(async () => {
    setBtStatus("scanning");
    try {
      const btConn = connectionsData?.find((c) => c.type === "bluetooth");
      const device = await scanAndConnect(
        btConn?.serviceUuid || undefined,
        (dv) => {
          const frame = parseAracerFrame(dv);
          if (frame) {
            setSeries((prev) => {
              const t = (prev[prev.length - 1]?.t ?? 0) + 1;
              const next: TelemetryPoint = {
                t,
                rpm: frame.rpm ?? prev[prev.length - 1].rpm,
                tps: frame.tps ?? prev[prev.length - 1].tps,
                map: frame.map ?? prev[prev.length - 1].map,
                iat: frame.iat ?? prev[prev.length - 1].iat,
                ect: frame.ect ?? prev[prev.length - 1].ect,
                afr: frame.afr ?? prev[prev.length - 1].afr,
                ign: frame.ign ?? prev[prev.length - 1].ign,
                inj: frame.inj ?? prev[prev.length - 1].inj,
                vbat: frame.vbat ?? prev[prev.length - 1].vbat,
                gear: frame.gear ?? prev[prev.length - 1].gear,
                wheelKph: prev[prev.length - 1].wheelKph,
                slipPct: prev[prev.length - 1].slipPct,
              };
              return [...prev, next].slice(-260);
            });
          }
        },
      );
      btDeviceRef.current = device;
      setBtDeviceName(device.name);
      setBtStatus("connected");
      toast("Bluetooth connected", { description: `Paired with ${device.name}` });

      if (btConn) {
        updateConnection.mutate({ id: btConn.id, status: "connected", deviceName: device.name, deviceId: device.id, lastConnectedAt: new Date() as any });
      }
    } catch (err: any) {
      setBtStatus("error");
      toast("Bluetooth error", { description: err.message || "Failed to connect" });
      setTimeout(() => setBtStatus(isBtAvailable() ? "idle" : "unavailable"), 3000);
    }
  }, [connectionsData]);

  const onBtDisconnect = useCallback(() => {
    if (btDeviceRef.current) btDisconnect(btDeviceRef.current);
    btDeviceRef.current = null;
    setBtDeviceName(null);
    setBtStatus(isBtAvailable() ? "idle" : "unavailable");
    toast("Bluetooth disconnected");
    const btConn = connectionsData?.find((c) => c.type === "bluetooth");
    if (btConn) updateConnection.mutate({ id: btConn.id, status: "disconnected" });
  }, [connectionsData]);

  const onWsConnect = useCallback(() => {
    if (wsLinkRef.current) wsLinkRef.current.close();
    const link = connectWs(
      (msg) => {
        if (msg.type === "telemetry_frame" && msg.data) {
          setSeries((prev) => {
            const t = (prev[prev.length - 1]?.t ?? 0) + 1;
            return [...prev, { ...msg.data, t }].slice(-260);
          });
        }
      },
      (status) => setWsStatus(status),
    );
    wsLinkRef.current = link;
    toast("WebSocket connecting");
    const wifiConn = connectionsData?.find((c) => c.type === "wifi");
    if (wifiConn) updateConnection.mutate({ id: wifiConn.id, status: "connected", lastConnectedAt: new Date() as any });
  }, [connectionsData]);

  const onWsDisconnect = useCallback(() => {
    wsLinkRef.current?.close();
    wsLinkRef.current = null;
    setWsStatus("disconnected");
    toast("WebSocket disconnected");
    const wifiConn = connectionsData?.find((c) => c.type === "wifi");
    if (wifiConn) updateConnection.mutate({ id: wifiConn.id, status: "disconnected" });
  }, [connectionsData]);

  const onToggleStream = () => {
    setStreaming((s) => {
      if (!s) toast("Stream started", { description: "Simulated live data feed active. Connect via BLE or WebSocket for real data." });
      else toast("Stream stopped");
      return !s;
    });
  };

  const doBackup = useCallback(() => {
    if (!profileId) return;
    const snapshot = { afrCruise, afrWot, ignTrim, fuelTrim, revLimit, tempProtect, notes: sessionNotes };
    createBackup.mutate({ profileId, label: `Backup ${new Date().toLocaleString()}`, snapshot });
    toast("Backup created", { description: "Tune snapshot saved to database." });
  }, [profileId, afrCruise, afrWot, ignTrim, fuelTrim, revLimit, tempProtect, sessionNotes]);

  const restoreFromBackup = useCallback((backup: TuneBackup) => {
    const snap = backup.snapshot as any;
    if (snap) {
      setAfrCruise(snap.afrCruise ?? 14.7);
      setAfrWot(snap.afrWot ?? 12.8);
      setIgnTrim(snap.ignTrim ?? 0);
      setFuelTrim(snap.fuelTrim ?? 0);
      setRevLimit(snap.revLimit ?? 10200);
      setTempProtect(snap.tempProtect ?? 0.6);
      if (snap.notes) setSessionNotes(snap.notes);
      toast("Restored", { description: `Recovered backup: ${backup.label}` });
    }
  }, []);

  const restoreFromSession = useCallback((session: TuneSession) => {
    setAfrCruise(session.afrCruise);
    setAfrWot(session.afrWot);
    setIgnTrim(session.ignTrim);
    setFuelTrim(session.fuelTrim);
    setRevLimit(session.revLimit);
    setTempProtect(session.tempProtect);
    if (session.notes) setSessionNotes(session.notes);
    if (session.preset) setSelectedPresetId(session.preset);
    toast("Session loaded", { description: `Loaded: ${session.name}` });
  }, []);

  const onRestore = useCallback(() => {
    if (!backupsData || backupsData.length === 0) {
      toast("No backups", { description: "Create a backup first." });
      return;
    }
    setConfirmRestore({ type: "backup", backup: backupsData[0] });
  }, [backupsData]);

  const handleConfirmRestore = useCallback(() => {
    if (!confirmRestore) return;
    if (confirmRestore.type === "backup") restoreFromBackup(confirmRestore.backup);
    else restoreFromSession(confirmRestore.session);
    setConfirmRestore(null);
  }, [confirmRestore, restoreFromBackup, restoreFromSession]);

  const onAddMaintenanceItem = useCallback((data: { title: string; description: string; category: string; priority: string; mileage: number | null }) => {
    if (!profileId) return;
    createMaintenance.mutate({ profileId, ...data, status: "pending" });
    toast("Maintenance item added", { description: data.title });
  }, [profileId]);

  const addNote = useCallback(() => {
    const text = noteInput.trim();
    if (!text) return;
    setSessionNotes((n) => [text, ...n].slice(0, 20));
    setNoteInput("");
    toast("Note added");
  }, [noteInput]);

  const onExport = () => {
    const blob = new Blob([JSON.stringify({ staged: { afrCruise, afrWot, ignTrim, fuelTrim, revLimit, tempProtect }, profileName: profile?.name, notes: sessionNotes, profile }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tune-${profile?.name?.replaceAll(" ", "-") ?? "export"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Exported");
  };

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const onImport = () => importInputRef.current?.click();
  const onFilePicked = async (file: File | null) => {
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (parsed.staged) {
        setAfrCruise(parsed.staged.afrCruise ?? 14.7);
        setAfrWot(parsed.staged.afrWot ?? 12.8);
        setIgnTrim(parsed.staged.ignTrim ?? 0);
        setFuelTrim(parsed.staged.fuelTrim ?? 0);
        setRevLimit(parsed.staged.revLimit ?? 10200);
        setTempProtect(parsed.staged.tempProtect ?? 0.6);
      }
      if (parsed.notes) setSessionNotes(parsed.notes);
      toast("Imported");
    } catch { toast("Import failed"); }
  };

  const applyIssueAction = (issue: Issue) => {
    if (autoBackup) doBackup();
    if (issue.id === "afr-lean-load") { setFuelTrim((v) => clamp(v + 2, -12, 12)); setIgnTrim((v) => clamp(v - 1, -6, 6)); setSessionNotes((n) => ["Auto: +2 fuel, -1 ign trim (lean load)", ...n].slice(0, 12)); }
    else if (issue.id === "ect-high" || issue.id === "ect-warm") { setTempProtect((v) => clamp(v + 0.15, 0, 1)); setIgnTrim((v) => clamp(v - 1, -6, 6)); setSessionNotes((n) => ["Auto: temp protect increased, ign reduced", ...n].slice(0, 12)); }
    else if (issue.id === "iat-high") { setAfrWot((v) => clamp(v - 0.1, 11.5, 13.6)); setIgnTrim((v) => clamp(v - 1, -6, 6)); setSessionNotes((n) => ["Auto: richer WOT AFR, reduced ign (IAT)", ...n].slice(0, 12)); }
    else { setSessionNotes((n) => [`Reviewed: ${issue.title}`, ...n].slice(0, 12)); }
    toast("Staged change applied");
  };

  const applyPreset = () => {
    if (autoBackup) doBackup();
    setSessionNotes((n) => [`Preset staged: ${preset?.name}`, ...n].slice(0, 12));
    toast("Preset staged", { description: preset?.name });
  };

  const saveSession = () => {
    if (!profileId) return;
    if (autoBackup) doBackup();
    createSession.mutate({
      profileId,
      name: `Session ${new Date().toLocaleString()}`,
      preset: selectedPresetId,
      afrCruise,
      afrWot,
      ignTrim,
      fuelTrim,
      revLimit,
      tempProtect,
      notes: sessionNotes,
      status: "staged",
    });

    if (profileId) {
      createMetric.mutate({ profileId, metricType: "afr_cruise_target", value: afrCruise, unit: "lambda" });
      createMetric.mutate({ profileId, metricType: "afr_wot_target", value: afrWot, unit: "lambda" });
      createMetric.mutate({ profileId, metricType: "rev_limit", value: revLimit, unit: "rpm" });
    }

    toast("Session saved", { description: "Tune session persisted to database." });
  };

  const saveTelemetrySnapshot = () => {
    if (!profileId) return;
    const last30 = series.slice(-30);
    createTelemetryLog.mutate({
      profileId,
      data: last30,
      pointCount: last30.length,
      durationSec: last30.length,
      summary: {
        avgRpm: last30.reduce((a, p) => a + p.rpm, 0) / last30.length,
        maxEct: Math.max(...last30.map((p) => p.ect)),
        avgAfr: last30.reduce((a, p) => a + p.afr, 0) / last30.length,
      },
    });
    toast("Telemetry saved", { description: "Last 30 seconds persisted." });
  };

  const onCompleteMaintenance = (id: number) => {
    updateMaintenance.mutate({ id, status: "completed", completedAt: new Date() as any });
    toast("Marked complete");
  };

  const connected = btStatus === "connected" || wsStatus === "connected";

  if (profilesLoading || seed.isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-grid">
        <div className="bg-aurora absolute inset-0 -z-10" />
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-[hsl(var(--primary))]" />
          <div className="font-display text-sm text-[hsl(var(--muted-foreground))]">Loading ECU profile...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-grid">
      <Toaster position="bottom-right" theme="dark" />
      <input ref={importInputRef} type="file" accept="application/json" className="hidden" data-testid="input-import-file" onChange={(e) => onFilePicked(e.target.files?.item(0) ?? null)} />

      <AddMaintenanceDialog open={showAddMaintenance} onOpenChange={setShowAddMaintenance} onAdd={onAddMaintenanceItem} />

      <AlertDialog open={confirmRestore !== null} onOpenChange={(v) => { if (!v) setConfirmRestore(null); }}>
        <AlertDialogContent className="glass border-card-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display">Confirm restore</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmRestore?.type === "backup"
                ? `This will replace your current staged tune with backup "${confirmRestore.backup.label}". Your current settings will be overwritten.`
                : confirmRestore?.type === "session"
                  ? `This will load session "${confirmRestore.session.name}" and overwrite your current staged tune settings.`
                  : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid="button-cancel-restore">Cancel</AlertDialogCancel>
            <AlertDialogAction data-testid="button-confirm-restore" onClick={handleConfirmRestore}>
              <RotateCcw className="mr-2 h-4 w-4" />Restore
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="bg-aurora">
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-12">
          {/* Header */}
          <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-card-border bg-[hsl(var(--card)/0.55)] px-3 py-1 text-xs text-[hsl(var(--muted-foreground))]">
                <span className={`inline-flex h-2 w-2 rounded-full ${connected ? "bg-[hsl(var(--chart-3))]" : "bg-[hsl(var(--primary))]"}`} />
                {connected ? "Connected" : "Simulation mode"}
              </div>
              <h1 className="mt-3 font-display text-3xl tracking-tight md:text-4xl">
                <span className="text-gradient">ARacer Tune Lab</span>
              </h1>
              <p className="mt-2 max-w-2xl text-sm text-[hsl(var(--muted-foreground))]">
                {profile ? `${profile.vehicleModel} — ${profile.ecuName} (${profile.serialNumber})` : "No profile loaded"}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge data-testid="status-bt" className={`border border-card-border ${btStatus === "connected" ? "bg-[hsl(var(--chart-3)/0.16)] text-[hsl(var(--chart-3))]" : "bg-secondary"}`}>
                <Bluetooth className="mr-1.5 h-3.5 w-3.5" />BT: {btStatus}
              </Badge>
              <Badge data-testid="status-ws" className={`border border-card-border ${wsStatus === "connected" ? "bg-[hsl(var(--chart-3)/0.16)] text-[hsl(var(--chart-3))]" : "bg-secondary"}`}>
                <Wifi className="mr-1.5 h-3.5 w-3.5" />WS: {wsStatus}
              </Badge>
              <Button data-testid="button-toggle-stream" onClick={onToggleStream} className="ring-glow">
                {streaming ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
                {streaming ? "Streaming" : "Start stream"}
              </Button>
              <Button data-testid="button-save-telemetry" onClick={saveTelemetrySnapshot} variant="secondary">
                <Save className="mr-2 h-4 w-4" />Log
              </Button>
            </div>
          </div>

          {/* KPIs */}
          <div className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <Kpi label="RPM" value={fmt(last.rpm, 0)} unit="rpm" icon={<Gauge className="h-5 w-5" />} />
            <Kpi label="AFR" value={fmt(last.afr, 2)} unit="λ" icon={<Activity className="h-5 w-5" />} />
            <Kpi label="ECT" value={fmt(last.ect, 1)} unit="°C" icon={<Thermometer className="h-5 w-5" />} />
            <Kpi label="Speed" value={fmt(last.wheelKph, 0)} unit="km/h" icon={<Car className="h-5 w-5" />} />
          </div>

          {/* Main grid */}
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2 space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <ChartCard title="RPM" subtitle="Engine speed" series={chartWindow} dataKey="rpm" color="hsl(195 95% 60%)" yDomain={[0, 12000]} />
                <ChartCard title="AFR" subtitle="Mixture trend" series={chartWindow} dataKey="afr" color="hsl(260 85% 68%)" yDomain={[10.5, 16.8]} />
                <ChartCard title="MAP" subtitle="Manifold pressure" series={chartWindow} dataKey="map" color="hsl(140 75% 52%)" yDomain={[0, 110]} />
                <ChartCard title="Temperatures" subtitle="ECT focus" series={chartWindow} dataKey="ect" color="hsl(32 95% 60%)" yDomain={[40, 120]} />
              </div>

              {/* ECU modules + info */}
              <div className="grid gap-4 md:grid-cols-2">
                <Card className="glass rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <Cpu className="h-4 w-4 text-[hsl(var(--primary))]" />
                      <div className="font-display text-sm">ECU modules</div>
                    </div>
                    <Badge className="border border-card-border bg-secondary">Gear {last.gear}</Badge>
                  </div>
                  <div className="mt-4 grid gap-2 text-sm">
                    {[
                      { k: "Engine", v: `Ign ${fmt(last.ign, 1)}° | Inj ${fmt(last.inj, 1)}ms`, icon: <Bolt className="h-4 w-4" /> },
                      { k: "Sensors", v: `TPS ${fmt(last.tps, 0)}% | VBAT ${fmt(last.vbat, 2)}V`, icon: <Layers className="h-4 w-4" /> },
                      { k: "Transmission", v: `Wheel ${fmt(last.wheelKph, 0)} km/h | Slip ${fmt(last.slipPct, 1)}%`, icon: <Wrench className="h-4 w-4" /> },
                    ].map((r) => (
                      <div key={r.k} className="flex items-center justify-between rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2" data-testid={`row-module-${r.k.toLowerCase()}`}>
                        <div className="flex items-center gap-2 text-[hsl(var(--muted-foreground))]">
                          <span className="text-[hsl(var(--primary))]">{r.icon}</span><span>{r.k}</span>
                        </div>
                        <div className="text-foreground">{r.v}</div>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="glass rounded-2xl p-4">
                  <div className="flex items-center gap-2 mb-3">
                    <MapPin className="h-4 w-4 text-[hsl(var(--primary))]" />
                    <div className="font-display text-sm">Context</div>
                    <Badge className="ml-auto border border-card-border bg-secondary">Session</Badge>
                  </div>
                  <div className="grid gap-2 text-sm">
                    <div className="flex items-center justify-between rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2">
                      <div className="flex items-center gap-2 text-[hsl(var(--muted-foreground))]"><CloudSun className="h-4 w-4 text-[hsl(var(--primary))]" />Weather</div>
                      <div className="text-foreground">Hot / humid</div>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2">
                      <div className="flex items-center gap-2 text-[hsl(var(--muted-foreground))]"><Bolt className="h-4 w-4 text-[hsl(var(--primary))]" />Fuel</div>
                      <div className="text-foreground">Pump 95</div>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2">
                      <div className="flex items-center gap-2 text-[hsl(var(--muted-foreground))]"><Activity className="h-4 w-4 text-[hsl(var(--primary))]" />Goal</div>
                      <div className="text-foreground">Safe power</div>
                    </div>
                  </div>
                </Card>
              </div>

              {/* ECU profile info + maintenance */}
              {profile && <EcuInfoPanel profile={profile} />}
              {maintenanceData && <MaintenancePanel logs={maintenanceData} onComplete={onCompleteMaintenance} onAddClick={() => setShowAddMaintenance(true)} />}
            </div>

            {/* Right panel */}
            <div className="lg:col-span-1">
              <Tabs defaultValue="analysis" className="w-full">
                <TabsList className="grid w-full grid-cols-4" data-testid="tabs-right">
                  <TabsTrigger value="analysis" data-testid="tab-analysis"><Sparkles className="mr-1.5 h-4 w-4" />Analysis</TabsTrigger>
                  <TabsTrigger value="tune" data-testid="tab-tune"><Gauge className="mr-1.5 h-4 w-4" />Tune</TabsTrigger>
                  <TabsTrigger value="connect" data-testid="tab-connect"><Signal className="mr-1.5 h-4 w-4" />Connect</TabsTrigger>
                  <TabsTrigger value="safety" data-testid="tab-safety"><Shield className="mr-1.5 h-4 w-4" />Safety</TabsTrigger>
                </TabsList>

                {/* Analysis tab */}
                <TabsContent value="analysis" className="mt-4">
                  <div className="glass rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-[hsl(var(--primary))]" /><div className="font-display text-sm">AI insights</div></div>
                        <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">Pattern checks + staged suggestions from the last 28s window</div>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3"><IssueList issues={issues} onApplyAction={applyIssueAction} /></div>
                </TabsContent>

                {/* Tune tab */}
                <TabsContent value="tune" className="mt-4">
                  <Card className="glass rounded-2xl p-4">
                    <div className="flex items-center gap-2 mb-3"><Settings className="h-4 w-4 text-[hsl(var(--primary))]" /><div className="font-display text-sm">Tune planner</div></div>

                    <div className="space-y-3">
                      <div>
                        <div className="mb-1 text-xs text-[hsl(var(--muted-foreground))]">Preset</div>
                        <div className="flex gap-2">
                          <Select value={selectedPresetId} onValueChange={setSelectedPresetId}>
                            <SelectTrigger data-testid="select-preset" className="flex-1"><SelectValue placeholder="Select preset" /></SelectTrigger>
                            <SelectContent>{presets.map((p) => (<SelectItem key={p.id} value={p.id} data-testid={`option-preset-${p.id}`}>{p.name}</SelectItem>))}</SelectContent>
                          </Select>
                          <Button data-testid="button-apply-preset" onClick={applyPreset} variant="secondary"><Sparkles className="mr-2 h-4 w-4" />Stage</Button>
                        </div>
                        <div className="mt-2 rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2 text-xs text-[hsl(var(--muted-foreground))]">{preset?.summary}</div>
                      </div>

                      <TuneSlider label="Cruise AFR target" value={afrCruise} min={13.8} max={15.4} step={0.05} onChange={setAfrCruise} testId="afr-cruise" />
                      <TuneSlider label="WOT AFR target" value={afrWot} min={11.5} max={13.6} step={0.05} onChange={setAfrWot} testId="afr-wot" />
                      <TuneSlider label="Ignition trim" value={ignTrim} min={-6} max={6} step={1} onChange={setIgnTrim} testId="ign-trim" unit="°" />
                      <TuneSlider label="Fuel trim" value={fuelTrim} min={-12} max={12} step={1} onChange={setFuelTrim} testId="fuel-trim" unit="%" />
                      <TuneSlider label="Rev limit" value={revLimit} min={9000} max={12000} step={100} onChange={setRevLimit} testId="rev-limit" unit="rpm" />
                      <TuneSlider label="Temp protection" value={tempProtect} min={0} max={1} step={0.05} onChange={setTempProtect} testId="temp-protect" />

                      <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3">
                        <div className="flex items-center justify-between">
                          <div className="text-xs text-[hsl(var(--muted-foreground))]">Staged summary</div>
                          <Badge className="border border-card-border bg-secondary">Staged</Badge>
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-[hsl(var(--muted-foreground))]">
                          <div>Cruise AFR: <span className="text-foreground">{fmt(afrCruise, 2)}</span></div>
                          <div>WOT AFR: <span className="text-foreground">{fmt(afrWot, 2)}</span></div>
                          <div>Ign trim: <span className="text-foreground">{ignTrim >= 0 ? `+${ignTrim}` : ignTrim}°</span></div>
                          <div>Fuel trim: <span className="text-foreground">{fuelTrim >= 0 ? `+${fuelTrim}` : fuelTrim}%</span></div>
                          <div>Rev limit: <span className="text-foreground">{revLimit}</span></div>
                          <div>Temp protect: <span className="text-foreground">{fmt(tempProtect, 2)}</span></div>
                        </div>
                      </div>

                      <Button data-testid="button-save-session" onClick={saveSession} className="w-full ring-glow">
                        <Save className="mr-2 h-4 w-4" />Save session to database
                      </Button>
                    </div>
                  </Card>

                  {/* Session history */}
                  {sessions && sessions.length > 0 && (
                    <Card className="glass rounded-2xl p-4 mt-4">
                      <div className="flex items-center gap-2 mb-3"><History className="h-4 w-4 text-[hsl(var(--primary))]" /><div className="font-display text-sm">Session history</div></div>
                      <div className="space-y-2">
                        {sessions.slice(0, 8).map((s) => (
                          <div key={s.id} className="flex items-center justify-between rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2 text-sm" data-testid={`row-session-${s.id}`}>
                            <div className="flex-1 min-w-0">
                              <div className="text-foreground truncate">{s.name}</div>
                              <div className="text-xs text-[hsl(var(--muted-foreground))]">
                                {s.preset ?? "custom"} | AFR {s.afrWot} | Ign {s.ignTrim >= 0 ? `+${s.ignTrim}` : s.ignTrim}° | Fuel {s.fuelTrim >= 0 ? `+${s.fuelTrim}` : s.fuelTrim}%
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <Button data-testid={`button-load-session-${s.id}`} variant="ghost" size="sm" onClick={() => setConfirmRestore({ type: "session", session: s })} className="text-xs">
                                <RotateCcw className="mr-1 h-3 w-3" />Load
                              </Button>
                              <Badge className="border border-card-border bg-secondary text-xs">{s.status}</Badge>
                            </div>
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}
                </TabsContent>

                {/* Connect tab */}
                <TabsContent value="connect" className="mt-4">
                  <DevicePanel
                    connections={connectionsData ?? []}
                    btStatus={btStatus}
                    wsStatus={wsStatus}
                    onBtConnect={onBtConnect}
                    onBtDisconnect={onBtDisconnect}
                    onWsConnect={onWsConnect}
                    onWsDisconnect={onWsDisconnect}
                    btDeviceName={btDeviceName}
                  />
                </TabsContent>

                {/* Safety tab */}
                <TabsContent value="safety" className="mt-4 space-y-4">
                  <Card className="glass rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2"><Shield className="h-4 w-4 text-[hsl(var(--primary))]" /><div className="font-display text-sm">Failsafe & recovery</div></div>
                        <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]">All changes are staged + backed up before apply actions.</div>
                      </div>
                      <Switch data-testid="switch-auto-backup" checked={autoBackup} onCheckedChange={(v) => setAutoBackup(Boolean(v))} />
                    </div>

                    <div className="mt-4 grid gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3">
                        <div className="text-xs text-[hsl(var(--muted-foreground))]">Total backups</div>
                        <div className="mt-1 font-display text-sm">{backupsData?.length ?? 0}</div>
                      </div>
                      <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3">
                        <div className="text-xs text-[hsl(var(--muted-foreground))]">Scope</div>
                        <div className="mt-1 text-sm">Fuel/ign trims, limits, notes</div>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button data-testid="button-backup-now" onClick={doBackup} variant="secondary"><Save className="mr-2 h-4 w-4" />Backup now</Button>
                      <Button data-testid="button-restore" onClick={onRestore} variant="secondary"><RefreshCcw className="mr-2 h-4 w-4" />Restore</Button>
                      <Button data-testid="button-export" onClick={onExport} variant="secondary"><Download className="mr-2 h-4 w-4" />Export</Button>
                      <Button data-testid="button-import" onClick={onImport} variant="secondary"><Upload className="mr-2 h-4 w-4" />Import</Button>
                    </div>
                  </Card>

                  <Card className="glass rounded-2xl p-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2"><HardDrive className="h-4 w-4 text-[hsl(var(--primary))]" /><div className="font-display text-sm">Safety status</div></div>
                      <Badge className="border border-card-border bg-[hsl(var(--chart-3)/0.16)] text-[hsl(var(--chart-3))]">Armed</Badge>
                    </div>
                    <div className="mt-3 space-y-2 text-sm text-[hsl(var(--muted-foreground))]">
                      <div className="flex items-center justify-between"><span>Temp protection</span><span className="text-foreground">Enabled</span></div>
                      <div className="flex items-center justify-between"><span>Lean guard</span><span className="text-foreground">Enabled</span></div>
                      <div className="flex items-center justify-between"><span>Voltage compensation</span><span className="text-foreground">Enabled</span></div>
                    </div>
                  </Card>

                  <Card className="glass rounded-2xl p-4">
                    <div className="flex items-center gap-2 mb-3"><MessageSquarePlus className="h-4 w-4 text-[hsl(var(--primary))]" /><div className="font-display text-sm">Session notes</div></div>
                    <div className="flex gap-2 mb-3">
                      <Input data-testid="input-add-note" value={noteInput} onChange={(e) => setNoteInput(e.target.value)} placeholder="Add a note..." className="flex-1" onKeyDown={(e) => { if (e.key === "Enter") addNote(); }} />
                      <Button data-testid="button-add-note" variant="secondary" size="sm" onClick={addNote} disabled={!noteInput.trim()}>
                        <Plus className="mr-1 h-3.5 w-3.5" />Add
                      </Button>
                    </div>
                    <div className="space-y-2 max-h-[280px] overflow-y-auto">
                      <AnimatePresence initial={false}>
                        {sessionNotes.map((n, i) => (
                          <motion.div key={`${n}-${i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }} className="group flex items-start gap-2 rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2 text-sm" data-testid={`text-note-${i}`}>
                            <span className="flex-1">{n}</span>
                            <button type="button" onClick={() => setSessionNotes((notes) => notes.filter((_, idx) => idx !== i))} className="opacity-0 group-hover:opacity-100 transition-opacity text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--destructive))]" data-testid={`button-delete-note-${i}`}>
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </motion.div>
                        ))}
                      </AnimatePresence>
                      {sessionNotes.length === 0 && <div className="py-4 text-center text-xs text-[hsl(var(--muted-foreground))]">No notes yet. Add one above.</div>}
                    </div>
                  </Card>

                  {/* Backup history */}
                  {backupsData && backupsData.length > 0 && (
                    <Card className="glass rounded-2xl p-4">
                      <div className="flex items-center gap-2 mb-3"><Clock className="h-4 w-4 text-[hsl(var(--primary))]" /><div className="font-display text-sm">Backup history ({backupsData.length})</div></div>
                      <div className="space-y-2 max-h-[300px] overflow-y-auto">
                        {backupsData.slice(0, 10).map((b) => (
                          <div key={b.id} className="flex items-center justify-between rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2 text-sm" data-testid={`row-backup-${b.id}`}>
                            <div className="flex-1 min-w-0">
                              <div className="text-foreground truncate">{b.label}</div>
                              <div className="text-xs text-[hsl(var(--muted-foreground))]">{b.createdAt ? new Date(b.createdAt).toLocaleString() : "—"}</div>
                            </div>
                            <Button data-testid={`button-restore-backup-${b.id}`} variant="ghost" size="sm" onClick={() => setConfirmRestore({ type: "backup", backup: b })} className="text-xs shrink-0">
                              <RotateCcw className="mr-1 h-3 w-3" />Restore
                            </Button>
                          </div>
                        ))}
                      </div>
                    </Card>
                  )}
                </TabsContent>
              </Tabs>
            </div>
          </div>

          {/* Disclaimer */}
          <div className="mt-10 rounded-2xl border border-card-border bg-[hsl(var(--card)/0.35)] p-4 text-xs text-[hsl(var(--muted-foreground))]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 text-[hsl(var(--chart-4))]" />
              <div data-testid="text-disclaimer">
                Bluetooth connectivity uses the Web Bluetooth API (Chrome/Edge on desktop or Android). iOS Safari does not support Web Bluetooth — for iOS use the X-Tune app.
                Wi-Fi connectivity uses a WebSocket relay through the server. All tune changes are staged and backed up.
                Actual ECU flashing requires validation and should be performed by a qualified tuner.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
