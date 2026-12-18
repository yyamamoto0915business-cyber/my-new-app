import { safeInAppPath } from "@/lib/native/app-shell";

/** お知らせのリンクは、このサイトの中の道すじだけ（javascript: や外のサイトは入れない・開かない） */
export function safeNotificationLink(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const safe = safeInAppPath(raw);
  return safe === "/" && raw !== "/" ? null : safe;
}
