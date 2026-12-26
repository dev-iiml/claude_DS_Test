import {
  FEATURE_SWITCHES,
  PLATFORM_LIMITS,
  RETENTION_SETTINGS,
  PROVIDER_KIND_LABELS,
  type ChangeRequestView,
  type ConfigView,
  type KindView,
} from "@/modules/integrations";

/** Display helpers for the /ops console. */

export const utc = (d: Date) => `${d.toISOString().slice(0, 16).replace("T", " ")} UTC`;

export type Tone = "neutral" | "success" | "warning" | "danger" | "info" | "brand";

export function kindStatus(k: KindView): { label: string; tone: Tone } {
  if (k.route?.paused) return { label: "Paused", tone: "danger" };
  if (k.selection.status === "not_configured") return { label: "Not configured", tone: "warning" };
  if (k.selection.status === "unavailable") return { label: "Unavailable", tone: "danger" };
  if (k.selection.status === "ok" && k.selection.via === "fallback") return { label: "On fallback", tone: "warning" };
  return { label: "Serving", tone: "success" };
}

export const UNAVAILABLE_COPY: Record<string, string> = {
  disabled: "The primary config is disabled.",
  misconfigured: "The primary config is missing an adapter or a secret env var.",
  mock_in_production: "Mock configs never serve production traffic.",
  circuit_open: "The primary's circuit is open and there is no healthy fallback.",
};

export function circuitTone(c: ConfigView["circuit"]): Tone {
  return c === "closed" ? "success" : c === "half_open" ? "warning" : "danger";
}

export const CIRCUIT_LABEL: Record<ConfigView["circuit"], string> = {
  closed: "Circuit closed",
  half_open: "Probing",
  open: "Circuit open",
};

export const HEALTH_TONE: Record<ConfigView["health"], Tone> = {
  unknown: "neutral",
  ok: "success",
  degraded: "warning",
  down: "danger",
};

export const MODE_TONE: Record<ConfigView["mode"], Tone> = { mock: "neutral", sandbox: "info", live: "brand" };

export const ACTION_LABEL: Record<string, string> = {
  create_config: "New config",
  update_config: "Edit config",
  set_route: "Change route",
  pause_kind: "Kill switch",
  resume_kind: "Lift kill switch",
  set_feature: "Feature switch",
  set_limit: "Platform limit",
  set_retention: "Retention",
};

export const STATUS_TONE: Record<ChangeRequestView["status"], Tone> = {
  pending: "warning",
  applied: "success",
  rejected: "danger",
  cancelled: "neutral",
  expired: "neutral",
  superseded: "neutral",
};

/** One-line description of what a change does (no secret values exist to show). */
/**
 * The headline of a change request. Feature switches and platform limits name the switch or limit itself; the
 * provider kind they are filed under (e.g. Company verification) would only confuse.
 */
export function changeTitle(c: ChangeRequestView): string {
  const action = ACTION_LABEL[c.action] ?? c.action;
  const p = c.payload;
  if (c.action === "set_feature") {
    const label = FEATURE_SWITCHES[String(p.feature) as keyof typeof FEATURE_SWITCHES]?.label ?? String(p.feature);
    return `${action} · ${label} → ${p.enabled ? "on" : "off"}`;
  }
  if (c.action === "set_limit") {
    const label = PLATFORM_LIMITS[String(p.limit) as keyof typeof PLATFORM_LIMITS]?.label ?? String(p.limit);
    return `${action} · ${label} → ${Number(p.value)}`;
  }
  if (c.action === "set_retention") {
    const def = RETENTION_SETTINGS[String(p.setting) as keyof typeof RETENTION_SETTINGS];
    const days = Number(p.days);
    return `${action} · ${def?.label ?? String(p.setting)} → ${days === 0 && def ? def.zeroMeans : `${days} days`}`;
  }
  return `${action} · ${PROVIDER_KIND_LABELS[c.kind]}`;
}

export function describeChange(c: ChangeRequestView, keys: Map<string, string>): string {
  const p = c.payload;
  switch (c.action) {
    case "create_config":
      return [
        `${String(p.key)} · ${String(p.adapter)} · ${String(p.mode)}${p.enabled ? " · enabled" : ""}`,
        `settings ${JSON.stringify(p.settings ?? {})}`,
        `secrets ${JSON.stringify(p.secretRefs ?? {})}`,
      ].join(" · ");
    case "update_config": {
      const changes = (p.changes ?? {}) as Record<string, unknown>;
      const parts = Object.entries(changes).map(([k, v]) =>
        k === "settings" || k === "secretRefs" ? `${k} → ${JSON.stringify(v)}` : `${k} → ${String(v)}`,
      );
      return `${c.configKey ?? "config"}: ${parts.join(", ")}`;
    }
    case "set_feature":
      return `${String(p.feature)} → ${p.enabled ? "on" : "off"}`;
    case "set_limit":
      return `${String(p.limit)} → ${Number(p.value)}`;
    case "set_retention":
      return `${String(p.setting)} → ${Number(p.days)} days`;
    case "set_route": {
      const primary = keys.get(String(p.primaryConfigId)) ?? "?";
      const fallback = p.fallbackConfigId ? (keys.get(String(p.fallbackConfigId)) ?? "?") : "none";
      return `primary ${primary} · fallback ${fallback}`;
    }
    case "pause_kind":
      return "Stop all calls";
    case "resume_kind":
      return "Resume calls";
    default:
      return c.action;
  }
}
