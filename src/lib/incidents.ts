import type { Incident, IncidentChange, IncidentType, ScpmIncidentResponse, ScpmIncidentRow } from "./types";
import { convertSeoulTmToWgs84, toNumber } from "./geo";

export const INCIDENT_API_URL = "https://scpm.seoul.go.kr/api/grip-proxy/data/360862";
export const ENDED_STATUSES = new Set(["상황종료", "병원도착", "완진"]);

const DISTRICT_BY_CODE: Record<string, string> = {
  "32": "미상",
  "43": "광진구",
  "45": "성동구"
};

export async function fetchIncidentRows(signal?: AbortSignal): Promise<ScpmIncidentResponse> {
  const response = await fetch(INCIDENT_API_URL, {
    signal,
    headers: {
      Accept: "application/json"
    }
  });

  if (!response.ok) {
    throw new Error(`SCPM API ${response.status}`);
  }

  return response.json();
}

export function normalizeIncident(row: ScpmIncidentRow): Incident {
  const x = toNumber(row.lttdVal);
  const y = toNumber(row.lgtdVal);
  const geo = convertSeoulTmToWgs84(x, y);
  const type = normalizeType(row.val3);
  const address1 = asText(row.val7);
  const districtName = parseDistrict(address1) || DISTRICT_BY_CODE[asText(row.val6)] || "미상";

  return {
    id: asText(row.val1) || asText(row.pk) || crypto.randomUUID(),
    rowId: asText(row.pk) || asText(row.amnDataSqno) || asText(row.val1),
    occurredAt: asText(row.val2),
    occurredLabel: formatIncidentTime(row.val2),
    occurredAgoLabel: formatIncidentAgo(row.val2),
    type,
    code: asText(row.val4),
    detail: asText(row.val5),
    districtCode: asText(row.val6),
    districtName,
    address1,
    address2: asText(row.val8),
    status: asText(row.val13) || "미상",
    station: asText(row.val14),
    sourceDate: asText(row.val15),
    updatedAt: asText(row.updt),
    sourceCoord: { x, y, crs: "EPSG:5181" },
    geo,
    raw: row
  };
}

export function normalizeIncidentSet(rows: ScpmIncidentRow[]): Incident[] {
  return rows
    .map(normalizeIncident)
    .sort((a, b) => {
      const occurred = b.occurredAt.localeCompare(a.occurredAt);
      return occurred || b.updatedAt.localeCompare(a.updatedAt);
    });
}

export function findIncidentChanges(previous: Incident[] | undefined, next: Incident[]): IncidentChange[] {
  if (!previous || previous.length === 0) return [];

  const previousById = new Map(previous.map((incident) => [incident.id, incident]));
  const changes: IncidentChange[] = [];

  for (const incident of next) {
    const old = previousById.get(incident.id);
    if (!old) {
      changes.push({ kind: "new", incident });
      continue;
    }

    if (
      old.status !== incident.status ||
      old.updatedAt !== incident.updatedAt ||
      asText(old.raw.val10) !== asText(incident.raw.val10) ||
      asText(old.raw.val11) !== asText(incident.raw.val11) ||
      asText(old.raw.val12) !== asText(incident.raw.val12)
    ) {
      changes.push({ kind: "updated", incident, previous: old });
    }
  }

  return changes
    .sort((a, b) => compareIncidentAlertTime(a.incident, b.incident))
    .slice(0, 5);
}

export function sortIncidentsByAlertTime(incidents: Incident[]) {
  return [...incidents].sort(compareIncidentAlertTime);
}

export function filterIncidents(
  incidents: Incident[],
  options: { type: IncidentType; statuses: string[]; search: string; hideEnded?: boolean }
) {
  const term = options.search.trim().toLowerCase();
  return incidents.filter((incident) => {
    if (options.hideEnded && ENDED_STATUSES.has(incident.status)) return false;
    if (options.type !== "전체" && incident.type !== options.type) return false;
    if (options.statuses.length > 0 && !options.statuses.includes(incident.status)) return false;
    if (!term) return true;

    return [
      incident.id,
      incident.type,
      incident.detail,
      incident.status,
      incident.station,
      incident.address1,
      incident.address2,
      incident.districtName
    ]
      .join(" ")
      .toLowerCase()
      .includes(term);
  });
}

export function getObservedStatuses(incidents: Incident[]) {
  return Array.from(new Set(incidents.map((incident) => incident.status).filter(Boolean))).sort();
}

function compareIncidentAlertTime(a: Incident, b: Incident) {
  return getIncidentAlertSortKey(b).localeCompare(getIncidentAlertSortKey(a));
}

function getIncidentAlertSortKey(incident: Incident) {
  return normalizeTimestamp(incident.updatedAt) || incident.occurredAt;
}

export function typeTone(type: string) {
  switch (type) {
    case "화재":
      return { label: "화재", icon: "🔥", className: "type-fire" };
    case "구조":
      return { label: "구조", icon: "🛟", className: "type-rescue" };
    case "구급":
      return { label: "구급", icon: "✚", className: "type-medical" };
    default:
      return { label: "기타", icon: "!", className: "type-etc" };
  }
}

export function statusClass(status: string) {
  if (["상황종료", "병원도착", "완진", "미이송", "귀소중", "오인처리"].includes(status)) return "status-muted";
  if (["현장도착", "활동개시"].includes(status)) return "status-green";
  if (["출동중", "지령하달"].includes(status)) return "status-red";
  if (["편성중", "이송중"].includes(status)) return "status-amber";
  return "status-blue";
}

export function formatIncidentTime(value: unknown) {
  const text = asText(value);
  if (!/^\d{14}$/.test(text)) return "--:--";
  return `${text.slice(8, 10)}:${text.slice(10, 12)}`;
}

export function formatIncidentAgo(value: unknown, now = new Date()) {
  const occurred = parseIncidentDate(value);
  if (!occurred) return "";

  const diffMs = now.getTime() - occurred.getTime();
  if (diffMs < 60_000) return "방금";

  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 60) return `${minutes}분전`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간전`;

  return `${Math.floor(hours / 24)}일전`;
}

export function formatFullDateTime(value: unknown) {
  const text = asText(value);
  if (!/^\d{14}$/.test(text)) return asText(value) || "-";
  return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6, 8)} ${text.slice(8, 10)}:${text.slice(10, 12)}:${text.slice(12, 14)}`;
}

export function asText(value: unknown): string {
  if (value == null) return "";
  return String(value).trim();
}

function normalizeType(value: unknown): Exclude<IncidentType, "전체"> {
  const text = asText(value);
  if (text === "화재" || text === "구조" || text === "구급") return text;
  return "기타";
}

function parseIncidentDate(value: unknown) {
  const text = asText(value);
  if (!/^\d{14}$/.test(text)) return null;
  return new Date(
    Number(text.slice(0, 4)),
    Number(text.slice(4, 6)) - 1,
    Number(text.slice(6, 8)),
    Number(text.slice(8, 10)),
    Number(text.slice(10, 12)),
    Number(text.slice(12, 14))
  );
}

function normalizeTimestamp(value: unknown) {
  const digits = asText(value).replace(/\D/g, "");
  return digits.length >= 14 ? digits.slice(0, 14) : "";
}

function parseDistrict(address: string) {
  return address.match(/[가-힣]+구/)?.[0] ?? "";
}
