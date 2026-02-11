import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BadgeCheck,
  Bluetooth,
  Bolt,
  Car,
  CloudSun,
  Cpu,
  Download,
  Gauge,
  HardDrive,
  Info,
  Layers,
  Loader2,
  MapPin,
  Play,
  RefreshCcw,
  Save,
  Settings,
  Shield,
  Signal,
  Sparkles,
  Thermometer,
  Upload,
  Wifi,
  Wrench,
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
import { toast } from "sonner";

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
  intent: "reliability" | "balanced" | "performance" | "wet" | "hot" | "cold";
  summary: string;
  targets: {
    afrCruise: number;
    afrWot: number;
    ignTrim: number;
    fuelTrim: number;
    revLimit: number;
    tempProtect: number;
  };
};

type Issue = {
  id: string;
  severity: "info" | "warn" | "critical";
  title: string;
  detail: string;
  evidence: string;
  suggestedAction: string;
};

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function fmt(n: number, digits = 0) {
  return n.toFixed(digits);
}

function seededNoise(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function buildInitialSeries() {
  const rand = seededNoise(42);
  const base: TelemetryPoint[] = [];
  let rpm = 1800;
  let tps = 6;
  let map = 38;
  let iat = 32;
  let ect = 74;
  let afr = 14.6;
  let ign = 16;
  let inj = 3.2;
  let vbat = 13.9;
  let gear = 3;
  let wheelKph = 42;
  let slipPct = 1.2;

  for (let t = 0; t < 140; t++) {
    const pulse = Math.sin(t / 7) * 0.6 + Math.sin(t / 19) * 0.25;
    const accel = Math.max(0, Math.sin(t / 13) * 0.8);

    rpm = clamp(rpm + pulse * 120 + accel * 220 + (rand() - 0.5) * 55, 1200, 9800);
    tps = clamp(tps + accel * 8 + pulse * 2 + (rand() - 0.5) * 1.2, 0, 100);
    map = clamp(map + accel * 18 + pulse * 4 + (rand() - 0.5) * 1.5, 20, 105);

    wheelKph = clamp(wheelKph + accel * 3.2 + (rand() - 0.5) * 0.8, 0, 160);
    if (wheelKph < 12) gear = 1;
    else if (wheelKph < 28) gear = 2;
    else if (wheelKph < 52) gear = 3;
    else if (wheelKph < 78) gear = 4;
    else gear = 5;

    ect = clamp(ect + accel * 0.18 + (rand() - 0.5) * 0.05, 55, 108);
    iat = clamp(iat + accel * 0.22 + (rand() - 0.5) * 0.2, 10, 72);

    const leanUnderLoad = accel > 0.55 ? 0.55 : 0;
    afr = clamp(14.7 - accel * 2.0 + pulse * 0.12 + (rand() - 0.5) * 0.08 + leanUnderLoad, 11.2, 16.2);

    ign = clamp(18 - accel * 6 + pulse * 0.7 + (rand() - 0.5) * 0.35, 6, 36);
    inj = clamp(3.1 + accel * 3.2 + pulse * 0.2 + (rand() - 0.5) * 0.15, 1.8, 12);
    vbat = clamp(13.9 + pulse * 0.05 + (rand() - 0.5) * 0.06, 12.1, 14.8);

    slipPct = clamp(slipPct + accel * 0.85 + (rand() - 0.5) * 0.4, 0, 14);

    base.push({
      t,
      rpm,
      tps,
      map,
      iat,
      ect,
      afr,
      ign,
      inj,
      vbat,
      gear,
      wheelKph,
      slipPct,
    });
  }

  return base;
}

function computeIssues(series: TelemetryPoint[]): Issue[] {
  const last = series[series.length - 1];
  const window = series.slice(-28);
  const afrWot = window.filter((p) => p.tps > 60);
  const afrLeanCount = afrWot.filter((p) => p.afr > 13.2).length;
  const afrRichCount = afrWot.filter((p) => p.afr < 11.6).length;

  const ectMax = Math.max(...window.map((p) => p.ect));
  const iatMax = Math.max(...window.map((p) => p.iat));
  const vbatMin = Math.min(...window.map((p) => p.vbat));
  const slipMax = Math.max(...window.map((p) => p.slipPct));

  const issues: Issue[] = [];

  if (afrLeanCount >= 6) {
    issues.push({
      id: "afr-lean-load",
      severity: "critical",
      title: "Lean under load detected",
      detail: "AFR is trending lean during high TPS windows. This can increase EGT and knock risk.",
      evidence: `Last: AFR ${fmt(last.afr, 2)} | WOT lean points: ${afrLeanCount}/${afrWot.length}`,
      suggestedAction: "Add fuel in the affected load cells (small steps), verify fuel pressure, and reduce ignition advance in the same region until stable.",
    });
  } else if (afrRichCount >= 7) {
    issues.push({
      id: "afr-rich-load",
      severity: "warn",
      title: "Rich under load",
      detail: "AFR is on the rich side at high TPS. This can reduce power and wash oil film over time.",
      evidence: `WOT rich points: ${afrRichCount}/${afrWot.length}`,
      suggestedAction: "Reduce fuel slightly in high TPS/high MAP cells, monitor ECT/IAT and smooth transitions.",
    });
  }

  if (ectMax > 103) {
    issues.push({
      id: "ect-high",
      severity: "critical",
      title: "Coolant temperature high",
      detail: "ECT exceeded the safe threshold in the recent window. Prioritize protection and reduce load.",
      evidence: `Recent max ECT: ${fmt(ectMax, 1)}°C`,
      suggestedAction: "Enable temperature-based torque/ignition protection, verify cooling system, and consider a conservative ignition trim until temps normalize.",
    });
  } else if (ectMax > 96) {
    issues.push({
      id: "ect-warm",
      severity: "warn",
      title: "Coolant temperature rising",
      detail: "ECT is trending warm. Not critical yet, but consider protective strategies.",
      evidence: `Recent max ECT: ${fmt(ectMax, 1)}°C`,
      suggestedAction: "Add a soft temp protection ramp and avoid long pulls until stable.",
    });
  }

  if (iatMax > 58) {
    issues.push({
      id: "iat-high",
      severity: "warn",
      title: "Intake air temperature high",
      detail: "IAT has reached levels where knock margin typically drops.",
      evidence: `Recent max IAT: ${fmt(iatMax, 1)}°C`,
      suggestedAction: "Use IAT-based ignition correction and verify airflow/heat soak; consider richer targets at peak IAT.",
    });
  }

  if (vbatMin < 12.6) {
    issues.push({
      id: "vbat-low",
      severity: "warn",
      title: "Battery/charging voltage low",
      detail: "Low voltage can affect injector deadtime and coil energy, impacting fueling and spark stability.",
      evidence: `Recent min VBAT: ${fmt(vbatMin, 2)}V`,
      suggestedAction: "Check charging system, grounds, and compensate injector deadtime if supported.",
    });
  }

  if (slipMax > 8.5) {
    issues.push({
      id: "slip-high",
      severity: "info",
      title: "Wheel slip observed",
      detail: "Slip spikes can distort acceleration-based learning and mislead tuning decisions.",
      evidence: `Recent max slip: ${fmt(slipMax, 1)}%`,
      suggestedAction: "Filter learning during slip events and validate tuning on consistent traction surfaces.",
    });
  }

  if (issues.length === 0) {
    issues.push({
      id: "stable",
      severity: "info",
      title: "Signals look stable",
      detail: "No high-risk patterns detected in the last window.",
      evidence: `ECT ${fmt(last.ect, 1)}°C | IAT ${fmt(last.iat, 1)}°C | AFR ${fmt(last.afr, 2)}`,
      suggestedAction: "Continue logging a few more pulls, then refine small areas (smoothing, transient response) rather than big swings.",
    });
  }

  return issues;
}

function makePresets(): Preset[] {
  return [
    {
      id: "reliability",
      name: "Reliability / Daily",
      intent: "reliability",
      summary: "Conservative ignition, richer WOT targets, stronger temp protection.",
      targets: { afrCruise: 14.5, afrWot: 12.4, ignTrim: -1, fuelTrim: +2, revLimit: 9800, tempProtect: 1 },
    },
    {
      id: "balanced",
      name: "Balanced",
      intent: "balanced",
      summary: "Smooth drivability, moderate WOT enrichment, mild protection ramps.",
      targets: { afrCruise: 14.7, afrWot: 12.8, ignTrim: 0, fuelTrim: 0, revLimit: 10200, tempProtect: 0.6 },
    },
    {
      id: "performance",
      name: "Performance (track)",
      intent: "performance",
      summary: "Sharper response and higher limits; requires good fuel + cooling.",
      targets: { afrCruise: 14.9, afrWot: 13.0, ignTrim: +1, fuelTrim: -1, revLimit: 11000, tempProtect: 0.4 },
    },
    {
      id: "wet",
      name: "Wet / Low traction",
      intent: "wet",
      summary: "Softer torque delivery, tighter slip filtering, conservative timing.",
      targets: { afrCruise: 14.7, afrWot: 12.7, ignTrim: -1, fuelTrim: +1, revLimit: 10200, tempProtect: 0.7 },
    },
    {
      id: "hot",
      name: "Hot weather",
      intent: "hot",
      summary: "IAT/ECT-aware protection; richer under high temps.",
      targets: { afrCruise: 14.6, afrWot: 12.5, ignTrim: -1, fuelTrim: +2, revLimit: 10200, tempProtect: 0.9 },
    },
    {
      id: "cold",
      name: "Cold weather",
      intent: "cold",
      summary: "Sharper response with sensible warm-up and transient smoothing.",
      targets: { afrCruise: 14.8, afrWot: 12.9, ignTrim: 0, fuelTrim: 0, revLimit: 10500, tempProtect: 0.6 },
    },
  ];
}

function SeverityBadge({ s }: { s: Issue["severity"] }) {
  const map = {
    info: { label: "Info", cls: "bg-secondary text-secondary-foreground border border-card-border" },
    warn: { label: "Watch", cls: "bg-[hsl(var(--chart-4)/0.14)] text-[hsl(var(--chart-4))] border border-[hsl(var(--chart-4)/0.28)]" },
    critical: { label: "Critical", cls: "bg-[hsl(var(--destructive)/0.16)] text-[hsl(var(--destructive-foreground))] border border-[hsl(var(--destructive)/0.35)]" },
  } as const;

  return (
    <span
      data-testid={`badge-severity-${s}`}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${map[s].cls}`}
    >
      {s === "critical" ? <AlertTriangle className="h-3.5 w-3.5" /> : s === "warn" ? <Info className="h-3.5 w-3.5" /> : <BadgeCheck className="h-3.5 w-3.5" />}
      {map[s].label}
    </span>
  );
}

function Header({ connected, streaming, onToggleStream }: { connected: boolean; streaming: boolean; onToggleStream: () => void }) {
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
      <div>
        <div className="inline-flex items-center gap-2 rounded-full border border-card-border bg-[hsl(var(--card)/0.55)] px-3 py-1 text-xs text-[hsl(var(--muted-foreground))]">
          <span className="inline-flex h-2 w-2 rounded-full bg-[hsl(var(--primary))]" />
          Prototype: telemetry + analysis + tune planner
        </div>
        <h1 className="mt-3 font-display text-3xl tracking-tight md:text-4xl">
          <span className="text-gradient">ARacer Tune Lab</span>
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-[hsl(var(--muted-foreground))]">
          Front-end prototype for reviewing ECU-style live data streams, generating risk-aware insights, and drafting tune changes with a built-in failsafe workflow.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge
          data-testid="status-connection"
          className={`border border-card-border ${connected ? "bg-[hsl(var(--chart-3)/0.16)] text-[hsl(var(--chart-3))]" : "bg-[hsl(var(--destructive)/0.16)] text-[hsl(var(--destructive-foreground))]"}`}
        >
          <Signal className="mr-1.5 h-3.5 w-3.5" />
          {connected ? "Device linked (simulated)" : "Disconnected"}
        </Badge>

        <Button
          data-testid="button-toggle-stream"
          onClick={onToggleStream}
          className="ring-glow"
        >
          {streaming ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Play className="mr-2 h-4 w-4" />}
          {streaming ? "Streaming" : "Start stream"}
        </Button>
      </div>
    </div>
  );
}

function Kpi({ label, value, unit, icon }: { label: string; value: string; unit?: string; icon: React.ReactNode }) {
  return (
    <div className="glass rounded-xl p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-[hsl(var(--muted-foreground))]" data-testid={`text-kpi-label-${label.toLowerCase().replaceAll(" ", "-")}`}>
            {label}
          </div>
          <div className="mt-2 flex items-end gap-2">
            <div className="font-display text-2xl tracking-tight" data-testid={`text-kpi-value-${label.toLowerCase().replaceAll(" ", "-")}`}>
              {value}
            </div>
            {unit ? (
              <div className="pb-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid={`text-kpi-unit-${label.toLowerCase().replaceAll(" ", "-")}`}>
                {unit}
              </div>
            ) : null}
          </div>
        </div>
        <div className="rounded-lg border border-card-border bg-[hsl(var(--card)/0.35)] p-2 text-[hsl(var(--primary))]">
          {icon}
        </div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  series,
  dataKey,
  color,
  yDomain,
}: {
  title: string;
  subtitle: string;
  series: TelemetryPoint[];
  dataKey: keyof TelemetryPoint;
  color: string;
  yDomain?: [number, number];
}) {
  const data = useMemo(() => series.map((p) => ({ ...p, time: p.t })), [series]);

  return (
    <Card className="glass overflow-hidden rounded-2xl">
      <div className="border-b border-card-border px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="font-display text-sm" data-testid={`text-chart-title-${title.toLowerCase().replaceAll(" ", "-")}`}>{title}</div>
            <div className="mt-0.5 text-xs text-[hsl(var(--muted-foreground))]" data-testid={`text-chart-subtitle-${title.toLowerCase().replaceAll(" ", "-")}`}>{subtitle}</div>
          </div>
          <div className="text-xs text-[hsl(var(--muted-foreground))]" data-testid={`text-chart-window-${title.toLowerCase().replaceAll(" ", "-")}`}>last {series.length}s</div>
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
            <YAxis
              domain={yDomain}
              tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
              width={36}
            />
            <RechartsTooltip
              contentStyle={{
                background: "hsl(220 30% 10% / 0.85)",
                border: "1px solid hsl(220 16% 22% / 0.9)",
                borderRadius: 12,
                boxShadow: "0 18px 40px -30px rgba(0,0,0,.9)",
                color: "hsl(210 25% 92%)",
              }}
              labelStyle={{ color: "hsl(215 12% 70%)" }}
              formatter={(v: any) => [typeof v === "number" ? fmt(v, 2) : v, String(dataKey).toUpperCase()]}
            />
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
              <div className="mt-2 text-sm text-[hsl(var(--muted-foreground))]" data-testid={`text-issue-detail-${it.id}`}>{it.detail}</div>
              <div className="mt-2 rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2 text-xs text-[hsl(var(--muted-foreground))]" data-testid={`text-issue-evidence-${it.id}`}>
                {it.evidence}
              </div>
              <div className="mt-3 text-sm" data-testid={`text-issue-action-${it.id}`}>
                <span className="text-[hsl(var(--muted-foreground))]">Suggested: </span>
                {it.suggestedAction}
              </div>
            </div>
            <Button
              data-testid={`button-apply-issue-${it.id}`}
              variant="secondary"
              onClick={() => onApplyAction(it)}
              className="shrink-0"
            >
              <Sparkles className="mr-2 h-4 w-4" />
              Apply
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

function ConnectionSettings({
  btEnabled,
  setBtEnabled,
  wifiEnabled,
  setWifiEnabled,
  uuid,
  setUuid,
  onConnect,
}: {
  btEnabled: boolean;
  setBtEnabled: (v: boolean) => void;
  wifiEnabled: boolean;
  setWifiEnabled: (v: boolean) => void;
  uuid: string;
  setUuid: (v: string) => void;
  onConnect: () => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="glass rounded-2xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Bluetooth className="h-4 w-4 text-[hsl(var(--primary))]" />
              <div className="font-display text-sm" data-testid="text-settings-bt-title">Bluetooth link</div>
            </div>
            <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-settings-bt-subtitle">
              Prototype-only UI. Real ECU / iOS app connectivity requires a backend + native bridge.
            </div>
          </div>
          <Switch
            data-testid="switch-bluetooth"
            checked={btEnabled}
            onCheckedChange={(v) => setBtEnabled(Boolean(v))}
          />
        </div>

        <div className="mt-4 space-y-3">
          <div>
            <div className="mb-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-bt-uuid-label">Service UUID</div>
            <Input
              data-testid="input-bt-uuid"
              value={uuid}
              onChange={(e) => setUuid(e.target.value)}
              placeholder="e.g. 0000fff0-0000-1000-8000-00805f9b34fb"
            />
          </div>

          <Button
            data-testid="button-connect-bluetooth"
            onClick={onConnect}
            disabled={!btEnabled}
            variant="secondary"
          >
            <Signal className="mr-2 h-4 w-4" />
            Scan & connect
          </Button>
        </div>
      </Card>

      <Card className="glass rounded-2xl p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Wifi className="h-4 w-4 text-[hsl(var(--primary))]" />
              <div className="font-display text-sm" data-testid="text-settings-wifi-title">Wi-Fi telemetry</div>
            </div>
            <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-settings-wifi-subtitle">
              Prototype UI for discovery + pairing. Real-time streaming would be implemented via device APIs.
            </div>
          </div>
          <Switch
            data-testid="switch-wifi"
            checked={wifiEnabled}
            onCheckedChange={(v) => setWifiEnabled(Boolean(v))}
          />
        </div>

        <div className="mt-4 grid gap-3">
          <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3">
            <div className="flex items-center justify-between">
              <div className="text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-wifi-discovery">Discovery</div>
              <Badge className="border border-card-border bg-secondary" data-testid="badge-wifi-status">
                {wifiEnabled ? "Ready" : "Disabled"}
              </Badge>
            </div>
            <div className="mt-2 text-sm" data-testid="text-wifi-hint">Set a local IP/port in a full build (not enabled in this mockup).</div>
          </div>

          <Button data-testid="button-connect-wifi" onClick={onConnect} disabled={!wifiEnabled} variant="secondary">
            <Signal className="mr-2 h-4 w-4" />
            Connect
          </Button>
        </div>
      </Card>
    </div>
  );
}

function FailsafePanel({
  autoBackup,
  setAutoBackup,
  lastBackupAt,
  onBackupNow,
  onRestore,
  onExport,
  onImport,
}: {
  autoBackup: boolean;
  setAutoBackup: (v: boolean) => void;
  lastBackupAt: string | null;
  onBackupNow: () => void;
  onRestore: () => void;
  onExport: () => void;
  onImport: () => void;
}) {
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card className="glass rounded-2xl p-4 lg:col-span-2">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-[hsl(var(--primary))]" />
              <div className="font-display text-sm" data-testid="text-failsafe-title">Failsafe & recovery</div>
            </div>
            <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-failsafe-subtitle">
              Draft changes are staged and backed up before "apply" actions.
            </div>
          </div>
          <Switch data-testid="switch-auto-backup" checked={autoBackup} onCheckedChange={(v) => setAutoBackup(Boolean(v))} />
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3">
            <div className="text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-backup-last-label">Last backup</div>
            <div className="mt-1 font-display text-sm" data-testid="text-backup-last-value">{lastBackupAt ?? "—"}</div>
          </div>
          <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3">
            <div className="text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-backup-scope">Scope</div>
            <div className="mt-1 text-sm" data-testid="text-backup-scope-value">Fuel/ignition trims, limits, protections, notes</div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Button data-testid="button-backup-now" onClick={onBackupNow} variant="secondary">
            <Save className="mr-2 h-4 w-4" />
            Backup now
          </Button>
          <Button data-testid="button-restore-backup" onClick={onRestore} variant="secondary">
            <RefreshCcw className="mr-2 h-4 w-4" />
            Restore
          </Button>
          <Button data-testid="button-export-profile" onClick={onExport} variant="secondary">
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
          <Button data-testid="button-import-profile" onClick={onImport} variant="secondary">
            <Upload className="mr-2 h-4 w-4" />
            Import
          </Button>
        </div>
      </Card>

      <Card className="glass rounded-2xl p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <HardDrive className="h-4 w-4 text-[hsl(var(--primary))]" />
            <div className="font-display text-sm" data-testid="text-safety-status-title">Safety status</div>
          </div>
          <Badge className="border border-card-border bg-[hsl(var(--chart-3)/0.16)] text-[hsl(var(--chart-3))]" data-testid="badge-safety-status">
            Armed
          </Badge>
        </div>

        <div className="mt-3 space-y-2 text-sm text-[hsl(var(--muted-foreground))]">
          <div className="flex items-center justify-between" data-testid="row-safety-item-temp">
            <span>Temp protection</span>
            <span className="text-foreground">Enabled</span>
          </div>
          <div className="flex items-center justify-between" data-testid="row-safety-item-lean">
            <span>Lean guard</span>
            <span className="text-foreground">Enabled</span>
          </div>
          <div className="flex items-center justify-between" data-testid="row-safety-item-voltage">
            <span>Voltage compensation</span>
            <span className="text-foreground">Enabled</span>
          </div>
          <Separator />
          <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3 text-xs" data-testid="text-safety-note">
            This is a UI prototype. Applying changes to an ECU must be validated against manufacturer docs and performed by a qualified tuner.
          </div>
        </div>
      </Card>
    </div>
  );
}

export default function TuneLab() {
  const [connected, setConnected] = useState(true);
  const [streaming, setStreaming] = useState(false);
  const [series, setSeries] = useState<TelemetryPoint[]>(() => buildInitialSeries());

  const [profileName, setProfileName] = useState("ARacer MiniX — Baseline");
  const [autoBackup, setAutoBackup] = useState(true);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);

  const [btEnabled, setBtEnabled] = useState(true);
  const [wifiEnabled, setWifiEnabled] = useState(false);
  const [uuid, setUuid] = useState("0000fff0-0000-1000-8000-00805f9b34fb");

  const presets = useMemo(() => makePresets(), []);
  const [selectedPresetId, setSelectedPresetId] = useState(presets[1]?.id ?? "balanced");

  const [afrCruise, setAfrCruise] = useState(14.7);
  const [afrWot, setAfrWot] = useState(12.8);
  const [ignTrim, setIgnTrim] = useState(0);
  const [fuelTrim, setFuelTrim] = useState(0);
  const [revLimit, setRevLimit] = useState(10200);
  const [tempProtect, setTempProtect] = useState(0.6);

  const [notes, setNotes] = useState<string[]>([
    "Baseline imported from last session (simulated).",
    "Warm-up: verify ECT sensor calibration.",
  ]);

  const baseBackupRef = useRef<string | null>(null);

  const last = series[series.length - 1];
  const issues = useMemo(() => computeIssues(series), [series]);

  const chartWindow = useMemo(() => series.slice(-60), [series]);

  const staged = useMemo(
    () => ({ afrCruise, afrWot, ignTrim, fuelTrim, revLimit, tempProtect }),
    [afrCruise, afrWot, ignTrim, fuelTrim, revLimit, tempProtect],
  );

  const preset = useMemo(() => presets.find((p) => p.id === selectedPresetId) ?? presets[1], [presets, selectedPresetId]);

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
        let gear = p.gear;
        if (wheelKph < 12) gear = 1;
        else if (wheelKph < 28) gear = 2;
        else if (wheelKph < 52) gear = 3;
        else if (wheelKph < 78) gear = 4;
        else gear = 5;

        const ect = clamp(p.ect + accel * 0.22 + (rand() - 0.5) * 0.06, 55, 112);
        const iat = clamp(p.iat + accel * 0.25 + (rand() - 0.5) * 0.25, 10, 76);

        const leanUnderLoad = accel > 0.6 ? 0.5 : 0;
        const afr = clamp(14.7 - accel * 2.05 + pulse * 0.12 + (rand() - 0.5) * 0.08 + leanUnderLoad, 11.0, 16.4);

        const ign = clamp(18 - accel * 6 + pulse * 0.7 + (rand() - 0.5) * 0.35, 4, 36);
        const inj = clamp(3.1 + accel * 3.5 + pulse * 0.2 + (rand() - 0.5) * 0.16, 1.7, 14);
        const vbat = clamp(13.8 + pulse * 0.05 + (rand() - 0.5) * 0.07, 12.1, 14.8);

        const slipPct = clamp(p.slipPct + accel * 0.9 + (rand() - 0.5) * 0.45, 0, 16);

        const next: TelemetryPoint = { t, rpm, tps, map, iat, ect, afr, ign, inj, vbat, gear, wheelKph, slipPct };
        const merged = [...prev, next].slice(-260);
        return merged;
      });
    }, 1000);

    return () => window.clearInterval(id);
  }, [streaming]);

  const onBackupNow = () => {
    const snapshot = JSON.stringify({ staged, profileName, notes });
    baseBackupRef.current = snapshot;
    const now = new Date();
    setLastBackupAt(now.toLocaleString());
    toast("Backup created", { description: "Tune profile snapshot saved locally (prototype)." });
  };

  const onRestore = () => {
    if (!baseBackupRef.current) {
      toast("No backup yet", { description: "Create a backup before restoring." });
      return;
    }
    try {
      const parsed = JSON.parse(baseBackupRef.current) as { staged: any; profileName: string; notes: string[] };
      setProfileName(parsed.profileName);
      setNotes(parsed.notes);
      setAfrCruise(parsed.staged.afrCruise);
      setAfrWot(parsed.staged.afrWot);
      setIgnTrim(parsed.staged.ignTrim);
      setFuelTrim(parsed.staged.fuelTrim);
      setRevLimit(parsed.staged.revLimit);
      setTempProtect(parsed.staged.tempProtect);
      toast("Restored", { description: "Recovered last backup snapshot." });
    } catch {
      toast("Restore failed", { description: "Backup format not recognized." });
    }
  };

  const onExport = () => {
    const blob = new Blob([JSON.stringify({ staged, profileName, notes }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `tune-profile-${profileName.replaceAll(" ", "-").toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast("Exported", { description: "Downloaded tune profile JSON." });
  };

  const importInputRef = useRef<HTMLInputElement | null>(null);

  const onImport = () => {
    importInputRef.current?.click();
  };

  const onFilePicked = async (file: File | null) => {
    if (!file) return;
    try {
      const txt = await file.text();
      const parsed = JSON.parse(txt) as { staged: any; profileName: string; notes: string[] };
      setProfileName(parsed.profileName);
      setNotes(parsed.notes);
      setAfrCruise(parsed.staged.afrCruise);
      setAfrWot(parsed.staged.afrWot);
      setIgnTrim(parsed.staged.ignTrim);
      setFuelTrim(parsed.staged.fuelTrim);
      setRevLimit(parsed.staged.revLimit);
      setTempProtect(parsed.staged.tempProtect);
      toast("Imported", { description: "Tune profile loaded." });
    } catch {
      toast("Import failed", { description: "That file doesn't look like a Tune Lab export." });
    }
  };

  const onConnect = () => {
    toast("Prototype connect", { description: "In a real build, this would trigger a device scan and pairing." });
    setConnected(true);
  };

  const onToggleStream = () => {
    if (!connected) {
      toast("Not connected", { description: "Connect to a device first." });
      return;
    }
    setStreaming((s) => !s);
    toast(streaming ? "Stream stopped" : "Stream started", { description: "Simulated live data feed." });
  };

  const applyIssueAction = (issue: Issue) => {
    if (autoBackup) onBackupNow();

    if (issue.id === "afr-lean-load") {
      setFuelTrim((v) => clamp(v + 2, -12, 12));
      setIgnTrim((v) => clamp(v - 1, -6, 6));
      setNotes((n) => ["Auto-action: Added +2 fuel trim and -1 ignition trim in high load window.", ...n].slice(0, 8));
    } else if (issue.id === "ect-high" || issue.id === "ect-warm") {
      setTempProtect((v) => clamp(v + 0.15, 0, 1));
      setIgnTrim((v) => clamp(v - 1, -6, 6));
      setNotes((n) => ["Auto-action: Increased temp protection and reduced ignition trim.", ...n].slice(0, 8));
    } else if (issue.id === "iat-high") {
      setAfrWot((v) => clamp(v - 0.1, 11.5, 13.6));
      setIgnTrim((v) => clamp(v - 1, -6, 6));
      setNotes((n) => ["Auto-action: Slightly richer WOT AFR and reduced ignition trim due to IAT.", ...n].slice(0, 8));
    } else if (issue.id === "vbat-low") {
      setNotes((n) => ["Action: Marked voltage warning; verify charging & deadtime compensation.", ...n].slice(0, 8));
    } else {
      setNotes((n) => [`Action: Reviewed '${issue.title}'. No parameter changes applied.`, ...n].slice(0, 8));
    }

    toast("Staged change applied", { description: "Changes were added to the staged tune plan (prototype)." });
  };

  const applyPreset = () => {
    if (autoBackup) onBackupNow();
    toast("Preset staged", { description: `${preset?.name ?? "Preset"} targets applied.` });
    setNotes((n) => [`Preset staged: ${preset?.name ?? "—"}`, ...n].slice(0, 8));
  };

  const applyToECU = () => {
    if (autoBackup) onBackupNow();
    toast("Prototype apply", {
      description:
        "This UI does not flash an ECU. A production build would validate, then write via a secure device bridge and confirm checksums.",
    });
    setNotes((n) => ["Apply requested (prototype). Awaiting real device writer + verification.", ...n].slice(0, 8));
  };

  return (
    <div className="min-h-screen bg-grid">
      <div className="bg-aurora">
        <div className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-12">
          <Header connected={connected} streaming={streaming} onToggleStream={onToggleStream} />

          <div className="mt-8 grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            <Kpi label="RPM" value={fmt(last.rpm, 0)} unit="rpm" icon={<Gauge className="h-5 w-5" />} />
            <Kpi label="AFR" value={fmt(last.afr, 2)} unit="λ" icon={<Activity className="h-5 w-5" />} />
            <Kpi label="ECT" value={fmt(last.ect, 1)} unit="°C" icon={<Thermometer className="h-5 w-5" />} />
            <Kpi label="Speed" value={fmt(last.wheelKph, 0)} unit="km/h" icon={<Car className="h-5 w-5" />} />
          </div>

          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2">
              <div className="grid gap-4 md:grid-cols-2">
                <ChartCard
                  title="RPM"
                  subtitle="Engine speed"
                  series={chartWindow}
                  dataKey="rpm"
                  color="hsl(195 95% 60%)"
                  yDomain={[0, 12000]}
                />
                <ChartCard
                  title="AFR"
                  subtitle="Mixture trend (sim)"
                  series={chartWindow}
                  dataKey="afr"
                  color="hsl(260 85% 68%)"
                  yDomain={[10.5, 16.8]}
                />
                <ChartCard
                  title="MAP"
                  subtitle="Manifold pressure"
                  series={chartWindow}
                  dataKey="map"
                  color="hsl(140 75% 52%)"
                  yDomain={[0, 110]}
                />
                <ChartCard
                  title="Temperatures"
                  subtitle="IAT & ECT focus"
                  series={chartWindow}
                  dataKey="ect"
                  color="hsl(32 95% 60%)"
                  yDomain={[40, 120]}
                />
              </div>

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <Card className="glass rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Cpu className="h-4 w-4 text-[hsl(var(--primary))]" />
                        <div className="font-display text-sm" data-testid="text-module-status-title">ECU modules</div>
                      </div>
                      <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-module-status-subtitle">
                        Snapshot comparison: engine, sensors, transmission (prototype)
                      </div>
                    </div>
                    <Badge className="border border-card-border bg-secondary" data-testid="badge-gear">Gear {last.gear}</Badge>
                  </div>

                  <div className="mt-4 grid gap-2 text-sm">
                    {[
                      { k: "Engine", v: `Ign ${fmt(last.ign, 1)}° | Inj ${fmt(last.inj, 1)}ms` , icon: <Bolt className="h-4 w-4" /> },
                      { k: "Sensors", v: `TPS ${fmt(last.tps, 0)}% | VBAT ${fmt(last.vbat, 2)}V` , icon: <Layers className="h-4 w-4" /> },
                      { k: "Transmission", v: `Wheel ${fmt(last.wheelKph, 0)} km/h | Slip ${fmt(last.slipPct, 1)}%` , icon: <Wrench className="h-4 w-4" /> },
                    ].map((row) => (
                      <div
                        key={row.k}
                        className="flex items-center justify-between rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2"
                        data-testid={`row-module-${row.k.toLowerCase()}`}
                      >
                        <div className="flex items-center gap-2 text-[hsl(var(--muted-foreground))]">
                          <span className="text-[hsl(var(--primary))]">{row.icon}</span>
                          <span>{row.k}</span>
                        </div>
                        <div className="text-foreground" data-testid={`text-module-value-${row.k.toLowerCase()}`}>{row.v}</div>
                      </div>
                    ))}
                  </div>
                </Card>

                <Card className="glass rounded-2xl p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-[hsl(var(--primary))]" />
                        <div className="font-display text-sm" data-testid="text-context-title">Context</div>
                      </div>
                      <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-context-subtitle">
                        Weather & session factors influence safe targets
                      </div>
                    </div>
                    <Badge className="border border-card-border bg-secondary" data-testid="badge-session">Session A</Badge>
                  </div>

                  <div className="mt-4 grid gap-2 text-sm">
                    <div className="flex items-center justify-between rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2" data-testid="row-context-weather">
                      <div className="flex items-center gap-2 text-[hsl(var(--muted-foreground))]">
                        <CloudSun className="h-4 w-4 text-[hsl(var(--primary))]" />
                        Weather
                      </div>
                      <div className="text-foreground" data-testid="text-context-weather">Hot / humid</div>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2" data-testid="row-context-fuel">
                      <div className="flex items-center gap-2 text-[hsl(var(--muted-foreground))]">
                        <FuelIcon />
                        Fuel
                      </div>
                      <div className="text-foreground" data-testid="text-context-fuel">Pump 95 (assumed)</div>
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2" data-testid="row-context-goal">
                      <div className="flex items-center gap-2 text-[hsl(var(--muted-foreground))]">
                        <TargetIcon />
                        Goal
                      </div>
                      <div className="text-foreground" data-testid="text-context-goal">Safe power</div>
                    </div>
                    <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-context-note">
                      In a full build, weather could be pulled from OS/location; here it’s a scenario toggle.
                    </div>
                  </div>
                </Card>
              </div>
            </div>

            <div className="lg:col-span-1">
              <Tabs defaultValue="analysis" className="w-full">
                <TabsList className="grid w-full grid-cols-3" data-testid="tabs-right">
                  <TabsTrigger value="analysis" data-testid="tab-analysis">
                    <Sparkles className="mr-2 h-4 w-4" />
                    Analysis
                  </TabsTrigger>
                  <TabsTrigger value="tune" data-testid="tab-tune">
                    <Gauge className="mr-2 h-4 w-4" />
                    Tune
                  </TabsTrigger>
                  <TabsTrigger value="safety" data-testid="tab-safety">
                    <Shield className="mr-2 h-4 w-4" />
                    Safety
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="analysis" className="mt-4">
                  <div className="glass rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Sparkles className="h-4 w-4 text-[hsl(var(--primary))]" />
                          <div className="font-display text-sm" data-testid="text-analysis-title">AI insights (prototype)</div>
                        </div>
                        <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-analysis-subtitle">
                          Pattern checks + safe, staged suggestions based on the last 28 seconds
                        </div>
                      </div>
                      <Button
                        data-testid="button-refresh-analysis"
                        variant="secondary"
                        onClick={() => toast("Analysis refreshed", { description: "Recomputed from the current window." })}
                      >
                        <RefreshCcw className="mr-2 h-4 w-4" />
                        Refresh
                      </Button>
                    </div>
                  </div>

                  <div className="mt-3">
                    <IssueList issues={issues} onApplyAction={applyIssueAction} />
                  </div>
                </TabsContent>

                <TabsContent value="tune" className="mt-4">
                  <Card className="glass rounded-2xl p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <Settings className="h-4 w-4 text-[hsl(var(--primary))]" />
                          <div className="font-display text-sm" data-testid="text-tune-title">Tune planner</div>
                        </div>
                        <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-tune-subtitle">
                          Presets + manual staging. Nothing writes to hardware in this mockup.
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 space-y-3">
                      <div>
                        <div className="mb-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-profile-name-label">Profile name</div>
                        <Input data-testid="input-profile-name" value={profileName} onChange={(e) => setProfileName(e.target.value)} />
                      </div>

                      <div>
                        <div className="mb-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-preset-label">Preset</div>
                        <div className="flex gap-2">
                          <Select value={selectedPresetId} onValueChange={(v) => setSelectedPresetId(v)}>
                            <SelectTrigger data-testid="select-preset" className="flex-1">
                              <SelectValue placeholder="Select preset" />
                            </SelectTrigger>
                            <SelectContent>
                              {presets.map((p) => (
                                <SelectItem key={p.id} value={p.id} data-testid={`option-preset-${p.id}`}>
                                  {p.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>

                          <Button data-testid="button-apply-preset" onClick={applyPreset} variant="secondary">
                            <Sparkles className="mr-2 h-4 w-4" />
                            Stage
                          </Button>
                        </div>
                        <div className="mt-2 rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-preset-summary">
                          {preset?.summary}
                        </div>
                      </div>

                      <TuneSlider
                        label="Cruise AFR target"
                        value={afrCruise}
                        min={13.8}
                        max={15.4}
                        step={0.05}
                        onChange={setAfrCruise}
                        testId="afr-cruise"
                      />
                      <TuneSlider
                        label="WOT AFR target"
                        value={afrWot}
                        min={11.5}
                        max={13.6}
                        step={0.05}
                        onChange={setAfrWot}
                        testId="afr-wot"
                      />
                      <TuneSlider
                        label="Ignition trim"
                        value={ignTrim}
                        min={-6}
                        max={6}
                        step={1}
                        onChange={setIgnTrim}
                        testId="ign-trim"
                        unit="°"
                      />
                      <TuneSlider
                        label="Fuel trim"
                        value={fuelTrim}
                        min={-12}
                        max={12}
                        step={1}
                        onChange={setFuelTrim}
                        testId="fuel-trim"
                        unit="%"
                      />
                      <TuneSlider
                        label="Rev limit"
                        value={revLimit}
                        min={9000}
                        max={12000}
                        step={100}
                        onChange={setRevLimit}
                        testId="rev-limit"
                        unit="rpm"
                      />
                      <TuneSlider
                        label="Temp protection strength"
                        value={tempProtect}
                        min={0}
                        max={1}
                        step={0.05}
                        onChange={setTempProtect}
                        testId="temp-protect"
                      />

                      <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3">
                        <div className="flex items-center justify-between">
                          <div className="text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-staged-title">Staged summary</div>
                          <Badge className="border border-card-border bg-secondary" data-testid="badge-staged">Staged</Badge>
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-[hsl(var(--muted-foreground))]">
                          <div data-testid="text-staged-afr-cruise">Cruise AFR: <span className="text-foreground">{fmt(afrCruise, 2)}</span></div>
                          <div data-testid="text-staged-afr-wot">WOT AFR: <span className="text-foreground">{fmt(afrWot, 2)}</span></div>
                          <div data-testid="text-staged-ign">Ign trim: <span className="text-foreground">{ignTrim >= 0 ? `+${ignTrim}` : ignTrim}°</span></div>
                          <div data-testid="text-staged-fuel">Fuel trim: <span className="text-foreground">{fuelTrim >= 0 ? `+${fuelTrim}` : fuelTrim}%</span></div>
                          <div data-testid="text-staged-rev">Rev limit: <span className="text-foreground">{revLimit}</span></div>
                          <div data-testid="text-staged-temp">Temp protect: <span className="text-foreground">{fmt(tempProtect, 2)}</span></div>
                        </div>
                      </div>

                      <Button data-testid="button-apply-ecu" onClick={applyToECU} className="w-full ring-glow">
                        <Cpu className="mr-2 h-4 w-4" />
                        Apply to ECU (prototype)
                      </Button>
                    </div>
                  </Card>

                  <div className="mt-4">
                    <ConnectionSettings
                      btEnabled={btEnabled}
                      setBtEnabled={setBtEnabled}
                      wifiEnabled={wifiEnabled}
                      setWifiEnabled={setWifiEnabled}
                      uuid={uuid}
                      setUuid={setUuid}
                      onConnect={onConnect}
                    />
                  </div>
                </TabsContent>

                <TabsContent value="safety" className="mt-4">
                  <FailsafePanel
                    autoBackup={autoBackup}
                    setAutoBackup={setAutoBackup}
                    lastBackupAt={lastBackupAt}
                    onBackupNow={onBackupNow}
                    onRestore={onRestore}
                    onExport={onExport}
                    onImport={onImport}
                  />

                  <div className="mt-4 grid gap-4">
                    <Card className="glass rounded-2xl p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <Activity className="h-4 w-4 text-[hsl(var(--primary))]" />
                            <div className="font-display text-sm" data-testid="text-notes-title">Session notes</div>
                          </div>
                          <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-notes-subtitle">
                            Auto-generated tuning notes + your decisions (prototype)
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 space-y-2">
                        <AnimatePresence initial={false}>
                          {notes.map((n, idx) => (
                            <motion.div
                              key={`${n}-${idx}`}
                              initial={{ opacity: 0, y: 6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -6 }}
                              transition={{ duration: 0.2 }}
                              className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] px-3 py-2 text-sm"
                              data-testid={`text-note-${idx}`}
                            >
                              {n}
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      </div>
                    </Card>

                    <Card className="glass rounded-2xl p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <Sparkles className="h-4 w-4 text-[hsl(var(--primary))]" />
                            <div className="font-display text-sm" data-testid="text-ml-title">Continuous improvement (prototype)</div>
                          </div>
                          <div className="mt-1 text-xs text-[hsl(var(--muted-foreground))]" data-testid="text-ml-subtitle">
                            A real build would learn from validated logs, not raw guesses.
                          </div>
                        </div>
                        <Badge className="border border-card-border bg-secondary" data-testid="badge-ml-mode">Offline</Badge>
                      </div>
                      <div className="mt-3 grid gap-2 text-sm text-[hsl(var(--muted-foreground))]">
                        <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3" data-testid="text-ml-point-1">
                          1) Import logs from X-Tune / ECU reader → normalize sensors & units
                        </div>
                        <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3" data-testid="text-ml-point-2">
                          2) Run rule checks + statistical drift detection (misfires, lean risk, temp, voltage)
                        </div>
                        <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3" data-testid="text-ml-point-3">
                          3) Suggest deltas with human review + staged apply + rollback
                        </div>
                        <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3" data-testid="text-ml-point-4">
                          4) Only learn from changes you mark as "validated" (keeps reliability)
                        </div>
                      </div>
                    </Card>
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </div>

          <input
            ref={importInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            data-testid="input-import-file"
            onChange={(e) => onFilePicked(e.target.files?.item(0) ?? null)}
          />

          <div className="mt-10 rounded-2xl border border-card-border bg-[hsl(var(--card)/0.35)] p-4 text-xs text-[hsl(var(--muted-foreground))]">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 text-[hsl(var(--chart-4))]" />
              <div data-testid="text-disclaimer">
                This is a front-end prototype. Real ECU flashing, iOS X-Tune ingestion, Bluetooth/Wi-Fi device access, and "AI" model execution require a full-stack + native implementation.
                Any tuning changes should be reviewed by a qualified professional and verified against manufacturer specifications.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TuneSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  unit,
  testId,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  unit?: string;
  testId: string;
}) {
  return (
    <div className="rounded-xl border border-card-border bg-[hsl(var(--card)/0.35)] p-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="text-xs text-[hsl(var(--muted-foreground))]" data-testid={`text-${testId}-label`}>{label}</div>
          <div className="mt-1 font-display text-sm" data-testid={`text-${testId}-value`}>
            {fmt(value, step < 1 ? 2 : 0)}{unit ? ` ${unit}` : ""}
          </div>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-card-border bg-[hsl(var(--card)/0.35)] text-[hsl(var(--muted-foreground))] transition hover:text-foreground hover:bg-[hsl(var(--card)/0.55)]"
              data-testid={`button-${testId}-info`}
            >
              <Info className="h-4 w-4" />
            </button>
          </TooltipTrigger>
          <TooltipContent>
            <div className="max-w-[240px] text-xs">Staged setting. In a real build, this maps to a table/cell region and must be validated.</div>
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="mt-3">
        <Slider
          data-testid={`slider-${testId}`}
          value={[value]}
          min={min}
          max={max}
          step={step}
          onValueChange={(v) => onChange(v[0] ?? value)}
        />
      </div>
    </div>
  );
}

function FuelIcon() {
  return <Bolt className="h-4 w-4 text-[hsl(var(--primary))]" />;
}

function TargetIcon() {
  return <Activity className="h-4 w-4 text-[hsl(var(--primary))]" />;
}
