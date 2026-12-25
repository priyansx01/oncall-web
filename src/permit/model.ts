import type { Attendance, Reliever } from "../api";

// What a One Day Work Permit says, worked out once: the permit screen and the PDF both draw
// from this, so the downloaded file always matches what the reliever sees. The permit itself
// stays in English, like the company's paper format.

const IST = { timeZone: "Asia/Kolkata" } as const;

export const permitTime = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { ...IST, hour: "2-digit", minute: "2-digit" }) : null;

export const permitDate = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = iso.slice(0, 10);
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
};

/** Masked Aadhaar (UIDAI: never print the full number) — the app only ever has the last 4 digits. */
export const maskedAadhaar = (last4: string | null | undefined) => (last4 && /^\d{4}$/.test(last4) ? `XXXX XXXX ${last4}` : null);

export type PermitLine = { label: string; value: string | null };
export type PermitSignRow = { designation: string; name: string; date: string };
export type PermitSection = { title: string; lines: PermitLine[] };

export type PermitModel = {
  permitNo: string | null;
  /** Set when ops rejected the day: the permit is shown as cancelled. */
  cancelled: string | null;
  head: PermitLine[];
  employee: PermitSection;
  work: PermitSection;
  safety: { title: string; items: string[]; note: string };
  instructions: { title: string };
  authorization: { title: string; columns: [string, string, string, string]; rows: PermitSignRow[] };
  completion: { title: string; note: string; lines: PermitLine[] };
};

export const PERMIT_TITLE = "ONE DAY WORK PERMIT";
export const PERMIT_EMPTY = "—";

export function permitModel(a: Attendance, reliever: Reliever): PermitModel {
  const verified = a.status === "verified";
  return {
    permitNo: a.permitNo ?? null,
    cancelled: a.status === "rejected" ? `Cancelled — rejected${a.rejectReason ? `: ${a.rejectReason}` : ""}` : null,
    head: [
      { label: "Company Name", value: "I Smart Facitech Pvt. Ltd." },
      { label: "Permit No.", value: a.permitNo ?? null },
      { label: "Date", value: permitDate(a.date) },
    ],
    employee: {
      title: "Employee / Contractor Details",
      lines: [
        { label: "Name", value: reliever.name },
        { label: "Employee ID / Contractor ID", value: reliever.oncallCode },
        { label: "Aadhaar No.", value: maskedAadhaar(reliever.aadhaarLast4) },
        { label: "Department / Company", value: "On-call reliever · I Smart Facitech" },
        { label: "Contact Number", value: reliever.mobile },
      ],
    },
    work: {
      title: "Work Details",
      lines: [
        { label: "Nature of Work", value: a.natureOfWork ?? "On-call duty" },
        { label: "Work Location", value: [a.siteName ?? a.siteCode, a.clientName].filter(Boolean).join(" · ") },
        { label: "Date of Work", value: permitDate(a.date) },
        { label: "Start Time", value: permitTime(a.checkInAt) },
        { label: "End Time", value: permitTime(a.checkOutAt) ?? (a.checkoutMissed ? "No check-out" : "In progress") },
      ],
    },
    safety: {
      title: "Safety Requirements",
      items: ["Safety Shoes", "Safety Helmet", "Safety Gloves", "Safety Goggles", "Reflective Jacket", "Other"],
      note: "As required at the site.",
    },
    instructions: { title: "Special Instructions" },
    authorization: {
      title: "Authorization",
      columns: ["Designation", "Name", "Signature", "Date"],
      rows: [
        { designation: "Supervisor", name: verified ? a.verifiedBy ?? "" : "Pending verification", date: verified ? permitDate(a.verifiedAt) ?? "" : "" },
        { designation: "Safety Officer", name: "", date: "" },
        { designation: "Department Head", name: "", date: "" },
      ],
    },
    completion: {
      title: "Work Completion",
      note: "I confirm that the assigned work has been completed safely and the work area has been restored to normal condition.",
      lines: [
        { label: "Employee / Contractor Signature", value: a.checkOutAt ? `${reliever.name ?? ""} (checked out in the app)` : null },
        { label: "Completion Time", value: permitTime(a.checkOutAt) },
        {
          label: "Supervisor Verification",
          value: verified ? `${a.verifiedBy ?? ""}${a.verifiedAt ? `, ${permitDate(a.verifiedAt)} ${permitTime(a.verifiedAt)}` : ""}` : null,
        },
      ],
    },
  };
}

/** The value as printed: blank values show a dash, like the screen. */
export const shown = (v: string | null | undefined) => (v?.trim() ? v : PERMIT_EMPTY);

/** File name without extension, e.g. "WP-ON272-211226". */
export function permitFileName(a: Attendance): string {
  const base = (a.permitNo ?? `Work-permit-${a.date}`).replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^-+|-+$/g, "");
  return base || "Work-permit";
}
