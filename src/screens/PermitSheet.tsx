import { IoClose, IoPrintOutline, IoShareSocialOutline } from "react-icons/io5";
import type { Attendance, Reliever } from "../api";
import { useLang } from "../i18n";
import { Button } from "../ui";

const IST = { timeZone: "Asia/Kolkata" } as const;
/** The permit itself stays in English, like the paper format; only the buttons follow the app language. */
const time = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleTimeString("en-IN", { ...IST, hour: "2-digit", minute: "2-digit" }) : null;
const dmy = (iso: string | null | undefined) => {
  if (!iso) return null;
  const d = iso.slice(0, 10);
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
};
/** Masked Aadhaar for the permit (UIDAI: never print the full number) — the app only ever has the last 4 digits. */
const maskedAadhaar = (last4: string | null | undefined) => (last4 && /^\d{4}$/.test(last4) ? `XXXX XXXX ${last4}` : null);
const SAFETY = ["Safety Shoes", "Safety Helmet", "Safety Gloves", "Safety Goggles", "Reflective Jacket", "Other"];

function Line({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="permit-line">
      <span>{label}</span>
      <b>{value?.trim() ? value : "—"}</b>
    </div>
  );
}

/**
 * One Day Work Permit (2026-12-21): every check-in is a one-day job with its own permit number,
 * laid out like the company's paper format. Print / Save as PDF uses the browser's print.
 */
export function PermitSheet({ a, reliever, onClose }: { a: Attendance; reliever: Reliever; onClose: () => void }) {
  const { t } = useLang();
  const rejected = a.status === "rejected";
  const verified = a.status === "verified";
  const share = async () => {
    const text = `One Day Work Permit ${a.permitNo ?? ""} — ${reliever.name ?? ""} (${reliever.oncallCode ?? ""}), ${a.siteName ?? a.siteCode}, ${dmy(a.date)}`;
    try {
      if (navigator.share) await navigator.share({ title: `Work permit ${a.permitNo ?? ""}`, text });
      else await navigator.clipboard?.writeText(text);
    } catch {
      /* the person closed the share sheet */
    }
  };

  return (
    <div className="permit-overlay" role="dialog" aria-modal="true" aria-label={t("work_permit")}>
      <div className="permit-actions no-print">
        <button className="permit-close" onClick={onClose} aria-label={t("close")}>
          <IoClose size={22} />
        </button>
        <div className="grow" />
        <Button small variant="secondary" icon={<IoShareSocialOutline size={16} />} onClick={() => void share()}>
          {t("permit_share")}
        </Button>
        <Button small icon={<IoPrintOutline size={16} />} onClick={() => window.print()}>
          {t("permit_print")}
        </Button>
      </div>

      <article className="permit-doc">
        <h1>ONE DAY WORK PERMIT</h1>
        {rejected && <p className="permit-cancel">Cancelled — rejected{a.rejectReason ? `: ${a.rejectReason}` : ""}</p>}
        <Line label="Company Name" value="I Smart Facitech Pvt. Ltd." />
        <Line label="Permit No." value={a.permitNo} />
        <Line label="Date" value={dmy(a.date)} />

        <h2>Employee / Contractor Details</h2>
        <Line label="Name" value={reliever.name} />
        <Line label="Employee ID / Contractor ID" value={reliever.oncallCode} />
        <Line label="Aadhaar No." value={maskedAadhaar(reliever.aadhaarLast4)} />
        <Line label="Department / Company" value="On-call reliever · I Smart Facitech" />
        <Line label="Contact Number" value={reliever.mobile} />

        <h2>Work Details</h2>
        <Line label="Nature of Work" value={a.natureOfWork ?? "On-call duty"} />
        <Line label="Work Location" value={[a.siteName ?? a.siteCode, a.clientName].filter(Boolean).join(" · ")} />
        <Line label="Date of Work" value={dmy(a.date)} />
        <Line label="Start Time" value={time(a.checkInAt)} />
        <Line label="End Time" value={time(a.checkOutAt) ?? (a.checkoutMissed ? "No check-out" : "In progress")} />

        <h2>Safety Requirements</h2>
        <div className="permit-safety">
          {SAFETY.map((s) => (
            <span key={s}>☐ {s}</span>
          ))}
        </div>
        <p className="permit-small">As required at the site.</p>

        <h2>Special Instructions</h2>
        <p className="permit-blank">&nbsp;</p>

        <h2>Authorization</h2>
        <table className="permit-table">
          <thead>
            <tr>
              <th>Designation</th>
              <th>Name</th>
              <th>Signature</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Supervisor</td>
              <td>{verified ? a.verifiedBy ?? "" : "Pending verification"}</td>
              <td />
              <td>{verified ? dmy(a.verifiedAt) ?? "" : ""}</td>
            </tr>
            <tr>
              <td>Safety Officer</td>
              <td />
              <td />
              <td />
            </tr>
            <tr>
              <td>Department Head</td>
              <td />
              <td />
              <td />
            </tr>
          </tbody>
        </table>

        <h2>Work Completion</h2>
        <p className="permit-small">
          I confirm that the assigned work has been completed safely and the work area has been restored to normal condition.
        </p>
        <Line label="Employee / Contractor Signature" value={a.checkOutAt ? `${reliever.name ?? ""} (checked out in the app)` : null} />
        <Line label="Completion Time" value={time(a.checkOutAt)} />
        <Line label="Supervisor Verification" value={verified ? `${a.verifiedBy ?? ""}${a.verifiedAt ? `, ${dmy(a.verifiedAt)} ${time(a.verifiedAt)}` : ""}` : null} />
      </article>
    </div>
  );
}

/** "Work permit WP-…" row with a View button — Home and the attendance history. */
export function PermitLink({ a, onOpen }: { a: Attendance; onOpen: (a: Attendance) => void }) {
  const { t } = useLang();
  if (!a.permitNo) return null;
  return (
    <button
      className="permit-link"
      onClick={(e) => {
        e.stopPropagation();
        onOpen(a);
      }}
    >
      {t("work_permit")}: <b>{a.permitNo}</b> · {t("view_permit")}
    </button>
  );
}
