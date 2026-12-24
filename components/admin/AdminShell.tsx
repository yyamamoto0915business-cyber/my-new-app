"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

type AdminShellProps = {
  adminEmail: string | null;
  adminRole: string | null;
  adminDisplayName?: string | null;
  children: ReactNode;
};

type NavIconId =
  | "dashboard"
  | "accounts"
  | "reviews"
  | "events"
  | "volunteers"
  | "passes"
  | "support"
  | "settings";

type NavTab = {
  href: string;
  label: string;
  /** href と同じときだけ（/admin のまとめ） */
  exact?: boolean;
  /** このタブとして扱うほかのページ（詳細ページなど） */
  also?: string[];
};

type NavGroup = {
  label: string;
  icon: NavIconId;
  href: string;
  tabs: NavTab[];
};

/**
 * 管理画面のメニュー。見るところを5つにまとめ、中のページはタブで切りかえる（2026-12-24）。
 * ページの URL は変えていない。
 */
const NAV_GROUPS: NavGroup[] = [
  {
    label: "やること",
    icon: "dashboard",
    href: "/admin",
    tabs: [
      { href: "/admin", label: "まとめ", exact: true },
      { href: "/admin/support", label: "問い合わせ・通報", also: ["/admin/inquiries"] },
    ],
  },
  {
    label: "人",
    icon: "accounts",
    href: "/admin/accounts",
    tabs: [
      { href: "/admin/accounts", label: "ユーザー・主催者", also: ["/admin/organizers"] },
      { href: "/admin/reviews", label: "審査・本人確認" },
    ],
  },
  {
    label: "掲載",
    icon: "events",
    href: "/admin/events",
    tabs: [
      { href: "/admin/events", label: "イベント" },
      { href: "/admin/volunteers", label: "募集・ボランティア" },
      { href: "/admin/proxy", label: "代わりに掲載" },
      { href: "/admin/announcements", label: "公開のお知らせ" },
    ],
  },
  { label: "お金", icon: "passes", href: "/admin/passes", tabs: [{ href: "/admin/passes", label: "参加パス・決済" }] },
  {
    label: "設定",
    icon: "settings",
    href: "/admin/settings",
    tabs: [{ href: "/admin/settings", label: "管理ログ・設定", also: ["/admin/logs", "/admin/others"] }],
  },
];

function tabMatches(tab: NavTab, pathname: string): boolean {
  if (tab.exact) return pathname === tab.href;
  return [tab.href, ...(tab.also ?? [])].some((h) => pathname === h || pathname.startsWith(`${h}/`));
}

function activeGroupOf(pathname: string): NavGroup | null {
  return NAV_GROUPS.find((g) => g.tabs.some((t) => tabMatches(t, pathname))) ?? null;
}

/** いま開いているまとまりの中のタブ（2つ以上あるときだけ） */
function AdminSectionTabs({ pathname }: { pathname: string }) {
  const group = activeGroupOf(pathname);
  if (!group || group.tabs.length < 2) return null;
  return (
    <nav aria-label={`${group.label}の中`} className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1 pb-0.5 [scrollbar-width:none]">
      {group.tabs.map((tab) => {
        const on = tabMatches(tab, pathname);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={on ? "page" : undefined}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
              on ? "bg-[#173f2c] text-[#f6ebc8]" : "bg-white text-[#2f4a3b] ring-1 ring-[#dfe5dd] hover:bg-[#f3f7f4]"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

function NavIcon({ icon, active }: { icon: NavIconId; active: boolean }) {
  const stroke = active ? "#f6ebc8" : "rgba(255,255,255,0.55)";
  const props = {
    className: "h-4 w-4",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke,
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };

  switch (icon) {
    case "dashboard":
      return (
        <svg {...props}>
          <path d="M3 13h8V3H3v10zM13 21h8v-6h-8v6zM13 3v6h8V3h-8zM3 21h8v-4H3v4z" />
        </svg>
      );
    case "accounts":
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="3" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "reviews":
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      );
    case "events":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M16 2v4M8 2v4M3 10h18" />
        </svg>
      );
    case "volunteers":
      return (
        <svg {...props}>
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "passes":
      return (
        <svg {...props}>
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <path d="M2 10h20" />
        </svg>
      );
    case "support":
      return (
        <svg {...props}>
          <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z" />
          <polyline points="22,6 12,13 2,6" />
        </svg>
      );
    case "settings":
      return (
        <svg {...props}>
          <path d="M3 4h18M3 9h18M3 14h18M3 19h18M8 4v16" />
        </svg>
      );
  }
}

export function AdminSidebar() {
  const pathname = usePathname();

  const activeGroup = activeGroupOf(pathname ?? "");

  return (
    <aside className="hidden w-56 shrink-0 self-start lg:sticky lg:top-[calc(var(--mg-pc-top-nav-h,52px)+3rem)] flex-col overflow-hidden rounded-xl shadow-sm ring-1 ring-[#e6e2d6] lg:flex" style={{ background: "#173f2c" }}>
      <div className="border-b border-white/10 px-3 py-3">
        <div
          className="text-[12px] font-semibold text-white"
          style={{ fontFamily: "var(--font-serif, serif)" }}
        >
          管理者画面
        </div>
        <div className="mt-0.5 text-[10px] tracking-[0.06em] text-white/70">
          まちのは Admin
        </div>
      </div>

      <nav className="flex-1 space-y-0.5 p-1.5" aria-label="管理者メニュー">
        {NAV_GROUPS.map((item) => {
          const active = activeGroup === item;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2.5 text-[14px] transition-colors ${
                active
                  ? "bg-[#0e2a1d] font-medium text-white"
                  : "text-white/75 hover:bg-white/10 hover:text-white"
              }`}
            >
              <span
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md ${
                  active ? "bg-white/15" : "bg-white/5"
                }`}
              >
                <NavIcon icon={item.icon} active={active} />
              </span>
              <span className="truncate">{item.label}</span>
              {active ? (
                <span className="ml-auto h-3.5 w-0.5 rounded-full bg-[#d9bc6e]" />
              ) : null}
            </Link>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-white/10 p-2">
        <Link
          href="/organizer/listings"
          className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          ← 主催者ページへ戻る
        </Link>
      </div>
    </aside>
  );
}

export function AdminShell({
  adminEmail,
  adminRole,
  adminDisplayName,
  children,
}: AdminShellProps) {
  const pathname = usePathname() ?? "";
  return (
    <div className="mg-admin min-h-screen-dvh" style={{ background: "#f7f6f2" }}>
      <div
        className="sticky top-0 z-[90] flex items-center justify-between gap-3 px-4 py-2 text-[12px] font-semibold tracking-[0.06em] min-[900px]:top-[var(--mg-pc-top-nav-h,52px)]"
        style={{ background: "#173f2c", color: "#f6ebc8" }}
      >
        <div className="flex items-center gap-2">
          <div
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: "#d9bc6e" }}
          />
          <span className="whitespace-nowrap">管理者モード</span>
        </div>
        <div className="flex min-w-0 items-center gap-2 truncate text-white/80">
          <span className="truncate">
            {adminDisplayName ?? adminEmail ?? "開発者ユーザー"}
          </span>
          <span className="hidden shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[9px] text-[#d9bc6e] sm:inline">
            {adminRole ?? "developer_admin"}
          </span>
        </div>
      </div>

      <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-2 py-2 md:px-3 md:py-3 lg:flex-row lg:gap-0">
        <div className="w-full overflow-x-auto rounded-lg bg-[#173f2c] p-1.5 lg:hidden">
          <div className="flex gap-1">
            {NAV_GROUPS.map((item) => {
              const active = activeGroupOf(pathname) === item;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex-1 shrink-0 whitespace-nowrap rounded-full px-2 py-1.5 text-center text-[13px] font-semibold ${
                    active ? "bg-[#f6ebc8] text-[#173f2c]" : "text-white/85 hover:bg-white/10"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
        </div>

        <AdminSidebar />

        <div
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-xl shadow-sm ring-1 ring-[#e6e2d6] lg:ml-3"
          style={{ background: "#f4faf6" }}
        >
          <main className="flex-1 overflow-x-hidden px-3 py-3 pb-[calc(84px+env(safe-area-inset-bottom,0px))] md:px-5 md:py-4 min-[900px]:pb-4">
            <AdminSectionTabs pathname={pathname} />
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
