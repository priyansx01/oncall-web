import { PermitLink } from "./PermitSheet";
import { useMemo, useState } from "react";
import { IoArrowForward, IoBusinessOutline, IoCheckmarkDone, IoChevronForward, IoDownloadOutline, IoLogOutOutline, IoTimeOutline, IoCalendarOutline, IoStatsChartOutline, IoWarningOutline } from "react-icons/io5";
import type { Attendance, Me } from "../api";
import type { InstallState } from "../install";
import { doneToday, earlyByMinutes, fmtDay, fmtMins, fmtTime, greeting, initials, minutesWorked, statusOf, totals } from "../lib";
import { useLang } from "../i18n";
import { Brand, Button, Card, IconCircle, SectionHeader, Sheet, Shell, StatusChip } from "../ui";
import { LanguageButton } from "./LanguagePicker";
import type { Tab } from "./Main";

export function HomeTab({
  me,
  now,
  install,
  onInstall,
  onCheckIn,
  onCheckOut,
  onTab,
  onAddBank,
  onPermit,
}: {
  me: Me;
  now: number;
  install: InstallState;
  onInstall: () => void;
  onCheckIn: () => void;
  onCheckOut: () => void;
  onTab: (t: Tab) => void;
  /** No bank account / cheque photo on file (paid on UPI before 2026-11-04). */
  onAddBank: () => void;
  onPermit: (a: Attendance) => void;
}) {
  const { t } = useLang();
  const r = me.reliever!;
  const open = me.open;
  const [confirmOut, setConfirmOut] = useState(false);
  const tot = useMemo(() => totals(me.recent ?? [], now, open, me.monthTotals), [me.recent, now, open, me.monthTotals]);
  // The latest day had no check-out: say so, so it isn't a surprise when it isn't paid as is.
  const missed = !open && me.recent[0]?.checkoutMissed ? me.recent[0] : null;
  // One check-in a day: once today is checked out, the card says so instead of offering another.
  const done = doneToday(me.recent ?? [], open);
  const early = earlyByMinutes(open, now);

  return (
    <Shell
      header={
        <>
          <div className="header-row">
            <Brand />
            <div className="header-actions">
              <LanguageButton light />
              <button className="avatar-sm" onClick={() => onTab("profile")} aria-label={t("tab_profile")}>
                {initials(r.name)}
              </button>
            </div>
          </div>
          <div className="welcome">
            <div className="greeting">{greeting()}</div>
            <div className="user-name">{(r.name ?? "").split(" ")[0] || t("role_title")} 👋</div>
            <div className="id-row">
              <i className="live-dot" />
              ID: {r.oncallCode}
            </div>
          </div>
        </>
      }
    >
      {install.show && (
        <div className="install-banner">
          <div className="install-icon">
            <img src="/icons/icon-192.png" alt="" />
          </div>
          <div className="grow">
            <b>{t("save_app")}</b>
            <span>{t("save_app_hint")}</span>
          </div>
          <Button small icon={<IoDownloadOutline size={16} />} onClick={onInstall}>
            {t("save")}
          </Button>
        </div>
      )}

      {(!r.accountNo || !r.passbookKey) && (
        <button className="menu-row" onClick={onAddBank}>
          <IconCircle tone="danger" size={40}>
            <IoWarningOutline size={20} />
          </IconCircle>
          <span className="grow">
            <b>{t("addbank_prompt")}</b>
            <span>{t("addbank_prompt_sub")}</span>
          </span>
          <IoChevronForward size={18} />
        </button>
      )}

      {done ? (
        <div className="clock-card done" role="status">
          <div className="clock-icon">
            <IoCheckmarkDone size={26} />
          </div>
          <div className="grow">
            <div className="clock-label">{t("clock_label")}</div>
            <div className="clock-title">{t("done_today")}</div>
            <div className="clock-sub">
              {done.checkOutAt ? t("done_today_sub", { time: fmtTime(done.checkOutAt) }) : t("done_today_sub_missed")}
            </div>
            <PermitLink a={done} onOpen={onPermit} />
          </div>
        </div>
      ) : (
        <button className={`clock-card${open ? " working" : ""}`} onClick={() => (open ? setConfirmOut(true) : onCheckIn())}>
          <div className="clock-icon">{open ? <IoLogOutOutline size={26} /> : <IoTimeOutline size={28} />}</div>
          <div className="grow">
            <div className="clock-label">{t("clock_label")}</div>
            <div className="clock-title">{open ? t("working_for", { time: fmtMins(minutesWorked(open, now)) }) : t("tap_check_in")}</div>
            <div className="clock-sub">{open ? t("since_tap_out", { time: fmtTime(open.checkInAt) }) : t("check_in_sub")}</div>
          </div>
          <div className="arrow-circle">
            <IoArrowForward size={18} />
          </div>
        </button>
      )}

      {missed && (
        <Card className="warn-card">
          <IoWarningOutline size={20} />
          <span>{t("missed_checkout_home", { day: fmtDay(missed.date), site: missed.siteName ?? missed.siteCode })}</span>
        </Card>
      )}

      {open && (
        <section className="block">
          <SectionHeader title={t("current_site")} />
          <Card className="site-card">
            <div className="site-top">
              <div className="building">
                <IoBusinessOutline size={24} />
              </div>
              <div className="grow">
                <div className="site-title">{open.siteName ?? open.siteCode}</div>
                <div className="site-sub">{open.siteUnlisted ? t("site_to_confirm") : (open.clientName ?? t("checked_in"))}</div>
              </div>
              <StatusChip label={t("on_duty")} tone="success" />
            </div>
            <div className="meta">
              <div>
                <IoTimeOutline size={16} /> {t("checked_in_at", { time: fmtTime(open.checkInAt) })}
              </div>
            </div>
            <PermitLink a={open} onOpen={onPermit} />
          </Card>
        </section>
      )}

      <section className="block">
        <SectionHeader title={t("hours_worked")} />
        <div className="tiles">
          {(
            [
              [t("today"), tot.today],
              [t("this_week"), tot.week],
              [t("this_month"), tot.month],
            ] as const
          ).map(([label, m]) => (
            <div key={label} className="tile">
              <b>{fmtMins(m)}</b>
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="block">
        <SectionHeader
          title={t("recent_days")}
          action={
            me.recent.length > 0 && (
              <button className="see-all" onClick={() => onTab("attendance")}>
                {t("see_all")} <IoChevronForward size={14} />
              </button>
            )
          }
        />
        {me.recent.length === 0 ? (
          <Card className="quiet">
            <IoCalendarOutline size={22} />
            <span>{t("no_checkins_home")}</span>
          </Card>
        ) : (
          <div className="list-card">
            {me.recent.slice(0, 4).map((a) => {
              const s = statusOf(a);
              return (
                <div key={a.id} className="day-row">
                  <div className="day-icon">
                    <IoStatsChartOutline size={18} />
                  </div>
                  <div className="grow">
                    <b>{fmtDay(a.date)}</b>
                    <span>
                      {a.siteName ?? a.siteCode}
                      {a.siteUnlisted && a.siteCode === "UNLISTED" ? ` · ${t("site_to_confirm")}` : ""}
                    </span>
                  </div>
                  <div className="right">
                    <b>{a.checkoutMissed ? "—" : fmtMins(minutesWorked(a, now))}</b>
                    <StatusChip label={s.label} tone={s.tone} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <Sheet open={confirmOut} onClose={() => setConfirmOut(false)}>
        <div className="sheet-head">
          <IconCircle tone="danger" size={64}>
            {early ? <IoWarningOutline size={30} /> : <IoLogOutOutline size={30} />}
          </IconCircle>
          <h3>{early ? t("early_out_title") : t("end_work_title")}</h3>
          {early ? (
            <p className="muted">{t("early_out_body", { time: fmtMins(early.worked), duty: fmtMins(early.duty) })}</p>
          ) : (
            <p className="muted">{t("end_work_body", { time: open ? fmtMins(minutesWorked(open, now)) : "", site: open?.siteName ?? "" })}</p>
          )}
        </div>
        {/* Leaving early: "keep working" is the main button, so a mis-tap doesn't end the day. */}
        <div className="sheet-actions">
          <Button variant={early ? "primary" : "secondary"} onClick={() => setConfirmOut(false)}>
            {early ? t("keep_working") : t("not_yet")}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setConfirmOut(false);
              onCheckOut();
            }}
          >
            {early ? t("check_out_early") : t("yes_check_out")}
          </Button>
        </div>
      </Sheet>
    </Shell>
  );
}
