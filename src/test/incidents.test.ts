import { describe, expect, it } from "vitest";
import { convertSeoulTmToWgs84 } from "../lib/geo";
import { filterIncidents, findIncidentChanges, formatIncidentAgo, normalizeIncident, sortIncidentsByAlertTime } from "../lib/incidents";
import type { ScpmIncidentRow } from "../lib/types";

const sample: ScpmIncidentRow = {
  updt: "2026-06-23 15:21:19",
  amnDataSqno: 1,
  rflbDataSqno: 2,
  dataKdSqno: 360862,
  basdtVal: "20260623152117",
  lttdVal: "206053.8249",
  lgtdVal: "453983.6948",
  fileCnt: 0,
  val1: "S0001T1148235757",
  val2: "20260623152117",
  val3: "화재",
  val4: "1",
  val5: "상가 건물 화재",
  val6: "11",
  val7: "동대문구 전농동1-1",
  val8: "왕산로 1",
  val9: "",
  val10: "",
  val11: "",
  val12: " ",
  val13: "출동중",
  val14: "동대문소방서",
  val15: "20260623",
  pk: 10
};

describe("incident normalization", () => {
  it("maps raw SCPM fields into app model", () => {
    const incident = normalizeIncident(sample);

    expect(incident.id).toBe("S0001T1148235757");
    expect(incident.rowId).toBe("10");
    expect(incident.type).toBe("화재");
    expect(incident.detail).toBe("상가 건물 화재");
    expect(incident.status).toBe("출동중");
    expect(incident.station).toBe("동대문소방서");
    expect(incident.address1).toContain("동대문구");
    expect(incident.raw.val9).toBe("");
  });

  it("converts Seoul TM-like coordinates into WGS84 Seoul bounds", () => {
    const result = convertSeoulTmToWgs84(206053.8249, 453983.6948);

    expect(result.valid).toBe(true);
    expect(result.latitude).toBeGreaterThan(37.5);
    expect(result.latitude).toBeLessThan(37.7);
    expect(result.longitude).toBeGreaterThan(126.9);
    expect(result.longitude).toBeLessThan(127.15);
  });

  it("keeps invalid coordinates off map", () => {
    const incident = normalizeIncident({ ...sample, lttdVal: "", lgtdVal: "" });

    expect(incident.geo.valid).toBe(false);
    expect(incident.geo.latitude).toBeNull();
    expect(incident.geo.longitude).toBeNull();
  });

  it("detects new and changed incidents without firing first load", () => {
    const base = normalizeIncident(sample);
    const changed = normalizeIncident({ ...sample, val13: "현장도착", updt: "2026-06-23 15:25:00" });
    const newIncident = normalizeIncident({ ...sample, val1: "S0001TNEW", pk: 11 });

    expect(findIncidentChanges(undefined, [base])).toEqual([]);
    expect(findIncidentChanges([base], [changed])).toHaveLength(1);
    expect(findIncidentChanges([base], [newIncident, changed])).toHaveLength(2);
  });

  it("hides ended incidents when the setting is enabled", () => {
    const active = normalizeIncident(sample);
    const ended = normalizeIncident({ ...sample, val1: "S0001TENDED", val13: "상황종료", pk: 12 });
    const hospitalArrived = normalizeIncident({ ...sample, val1: "S0001THOSPITAL", val13: "병원도착", pk: 13 });
    const fireOut = normalizeIncident({ ...sample, val1: "S0001TFIREOUT", val13: "완진", pk: 14 });

    expect(
      filterIncidents([active, ended, hospitalArrived, fireOut], {
        type: "전체",
        statuses: [],
        search: "",
        hideEnded: true
      }).map(
        (incident) => incident.id
      )
    ).toEqual([active.id]);
    expect(
      filterIncidents([active, ended, hospitalArrived, fireOut], {
        type: "전체",
        statuses: [],
        search: "",
        hideEnded: false
      })
    ).toHaveLength(4);
  });

  it("formats incident age labels", () => {
    const now = new Date(2026, 5, 23, 15, 31, 17);

    expect(formatIncidentAgo("20260623153110", now)).toBe("방금");
    expect(formatIncidentAgo("20260623152117", now)).toBe("10분전");
    expect(formatIncidentAgo("20260623133117", now)).toBe("2시간전");
  });

  it("sorts alerts by latest update time before occurrence time", () => {
    const newestUpdate = normalizeIncident({
      ...sample,
      val1: "S0001TOLDUPDATED",
      val2: "20260623140000",
      updt: "2026-06-23 16:40:00",
      pk: 15
    });
    const newestOccurrence = normalizeIncident({
      ...sample,
      val1: "S0001TNEWOCCURRED",
      val2: "20260623163000",
      updt: "2026-06-23 16:31:00",
      pk: 16
    });

    expect(sortIncidentsByAlertTime([newestOccurrence, newestUpdate]).map((incident) => incident.id)).toEqual([
      newestUpdate.id,
      newestOccurrence.id
    ]);
  });
});
