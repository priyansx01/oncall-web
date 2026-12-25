import type { Attendance, Reliever } from "../api";
import { reportError } from "../crash";
import { isIOS, isStandalone } from "../install";
import { appCan, inApp, savePdfInApp } from "../shell";
import { permitFileName } from "./model";
import { permitPdf } from "./permitPdf";
import { toBytes } from "./pdfWriter";

// Getting the permit PDF onto the phone (2026-12-25):
// - iSmart app: the page makes the PDF and hands it to the app, which saves it to Downloads
//   (Android) or opens the share sheet (iPhone) and shows its own "Saved" message. An app
//   version from before this can't take files: the page asks the person to update it.
// - Browser: a normal file download named after the permit, e.g. WP-ON272-211226.pdf. On an
//   iPhone home-screen app, where downloads have nowhere to go, the share sheet instead.

export type PermitDelivery =
  | { kind: "downloaded"; file: string }
  | { kind: "app" } // the app took it and confirms on its own
  | { kind: "shared" }
  | { kind: "dismissed" }
  | { kind: "update_app" }
  | { kind: "no_file_share" } // this browser can't share files: the caller shares text
  | { kind: "failed" };

export async function deliverPermit(a: Attendance, reliever: Reliever, mode: "download" | "share"): Promise<PermitDelivery> {
  const name = permitFileName(a);
  const file = `${name}.pdf`;
  const inside = inApp();
  if (inside && !appCan("pdf")) return mode === "share" ? { kind: "no_file_share" } : { kind: "update_app" };

  let pdf: string;
  try {
    pdf = permitPdf(a, reliever);
  } catch (e) {
    reportError(e, "oncall-pwa:permit-pdf", false);
    return { kind: "failed" };
  }

  if (inside) {
    const outcome = await savePdfInApp(name, btoa(pdf), mode);
    return outcome === "failed" ? { kind: "failed" } : { kind: "app" };
  }

  const bytes = toBytes(pdf);
  const blob = new Blob([bytes], { type: "application/pdf" });
  const shareFile = typeof File === "function" ? new File([blob], file, { type: "application/pdf" }) : null;
  const canShareFile = !!shareFile && !!navigator.canShare?.({ files: [shareFile] });

  if (mode === "share" || (isIOS() && isStandalone())) {
    if (canShareFile && shareFile) {
      try {
        await navigator.share({ files: [shareFile], title: `Work permit ${a.permitNo ?? ""}`.trim() });
        return { kind: "shared" };
      } catch (e) {
        if ((e as DOMException)?.name === "AbortError") return { kind: "dismissed" };
        if (mode === "share") return { kind: "no_file_share" };
        // Download on an iPhone home-screen app with sharing refused: try the plain download.
      }
    } else if (mode === "share") {
      return { kind: "no_file_share" };
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return { kind: "downloaded", file };
  } catch (e) {
    reportError(e, "oncall-pwa:permit-download", false);
    return { kind: "failed" };
  }
}
