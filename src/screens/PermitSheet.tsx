import { useEffect, useRef, useState } from "react";
import { IoClose, IoDownloadOutline, IoPrintOutline, IoShareSocialOutline } from "react-icons/io5";
import type { Attendance, Reliever } from "../api";
import { useLang } from "../i18n";
import { PERMIT_TITLE, type PermitLine, permitDate, permitModel, shown } from "../permit/model";
import { deliverPermit, type PermitDelivery } from "../permit/deliver";
import { inApp } from "../shell";
import { Button } from "../ui";

function Line({ label, value }: PermitLine) {
  return (
    <div className="permit-line">
      <span>{label}</span>
      <b>{shown(value)}</b>
    </div>
  );
}

/**
 * One Day Work Permit (2026-12-21): every check-in is a one-day job with its own permit number,
 * laid out like the company's paper format. The permit itself stays in English; only the buttons
 * follow the app language. Download PDF (2026-12-25) saves a real file named after the permit,
 * in a browser and in the iSmart app; Print stays for browsers (a WebView can't print).
 */
export function PermitSheet({ a, reliever, onClose }: { a: Attendance; reliever: Reliever; onClose: () => void }) {
  const { t } = useLang();
  const m = permitModel(a, reliever);
  const [busy, setBusy] = useState<"download" | "share" | null>(null);
  const [note, setNote] = useState<{ text: string; tone: "ok" | "warn" } | null>(null);
  const noteTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(noteTimer.current), []);

  const say = (text: string, tone: "ok" | "warn") => {
    clearTimeout(noteTimer.current);
    setNote({ text, tone });
    noteTimer.current = setTimeout(() => setNote(null), 6000);
  };

  const shareText = async () => {
    const text = `One Day Work Permit ${a.permitNo ?? ""} — ${reliever.name ?? ""} (${reliever.oncallCode ?? ""}), ${a.siteName ?? a.siteCode}, ${permitDate(a.date)}`;
    try {
      if (navigator.share) await navigator.share({ title: `Work permit ${a.permitNo ?? ""}`, text });
      else await navigator.clipboard?.writeText(text);
    } catch {
      /* the person closed the share sheet */
    }
  };

  const run = async (mode: "download" | "share") => {
    if (busy) return;
    setBusy(mode);
    let r: PermitDelivery;
    try {
      r = await deliverPermit(a, reliever, mode);
    } finally {
      setBusy(null);
    }
    if (r.kind === "downloaded") say(t("permit_downloaded", { name: r.file }), "ok");
    else if (r.kind === "update_app") say(t("permit_update_app"), "warn");
    else if (r.kind === "failed") say(t("permit_download_failed"), "warn");
    else if (r.kind === "no_file_share") await shareText();
  };

  const canPrint = !inApp(); // a WebView can't print
  return (
    <div className="permit-overlay" role="dialog" aria-modal="true" aria-label={t("work_permit")}>
      <div className={`permit-actions no-print${canPrint ? " has-print" : ""}`}>
        <button className="permit-close" onClick={onClose} aria-label={t("close")}>
          <IoClose size={22} />
        </button>
        <div className="grow" />
        {canPrint && (
          <button className="permit-close" onClick={() => window.print()} aria-label={t("permit_print")} title={t("permit_print")}>
            <IoPrintOutline size={19} />
          </button>
        )}
        <Button small variant="secondary" loading={busy === "share"} icon={<IoShareSocialOutline size={16} />} onClick={() => void run("share")}>
          {t("permit_share")}
        </Button>
        <Button small loading={busy === "download"} icon={<IoDownloadOutline size={16} />} onClick={() => void run("download")}>
          {t("permit_download")}
        </Button>
      </div>
      {note && (
        <p className={`permit-note no-print ${note.tone}`} role="status">
          {note.text}
        </p>
      )}

      <article className="permit-doc">
        <h1>{PERMIT_TITLE}</h1>
        {m.cancelled && <p className="permit-cancel">{m.cancelled}</p>}
        {m.head.map((l) => (
          <Line key={l.label} {...l} />
        ))}

        <h2>{m.employee.title}</h2>
        {m.employee.lines.map((l) => (
          <Line key={l.label} {...l} />
        ))}

        <h2>{m.work.title}</h2>
        {m.work.lines.map((l) => (
          <Line key={l.label} {...l} />
        ))}

        <h2>{m.safety.title}</h2>
        <div className="permit-safety">
          {m.safety.items.map((s) => (
            <span key={s}>☐ {s}</span>
          ))}
        </div>
        <p className="permit-small">{m.safety.note}</p>

        <h2>{m.instructions.title}</h2>
        <p className="permit-blank">&nbsp;</p>

        <h2>{m.authorization.title}</h2>
        <table className="permit-table">
          <thead>
            <tr>
              {m.authorization.columns.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {m.authorization.rows.map((r) => (
              <tr key={r.designation}>
                <td>{r.designation}</td>
                <td>{r.name}</td>
                <td />
                <td>{r.date}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h2>{m.completion.title}</h2>
        <p className="permit-small">{m.completion.note}</p>
        {m.completion.lines.map((l) => (
          <Line key={l.label} {...l} />
        ))}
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
