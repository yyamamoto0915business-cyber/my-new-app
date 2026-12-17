"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Banknote,
  CreditCard,
  ChevronDown,
  Maximize2,
  Minimize2,
  Minus,
  Nfc,
  Pencil,
  Plus,
  QrCode,
  ScanLine,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { usePosFocusMode } from "@/hooks/use-pos-focus-mode";
import { useOrganizerRole } from "@/hooks/use-organizer-role";
import { roleAtLeast } from "@/lib/organizer/team";
import {
  POS_CATEGORIES,
  formatYen,
  type PosCartLine,
  type PosCategoryId,
  type PosPaymentMethod,
  type PosProduct,
  type PosSale,
  type PosSalesSummary,
} from "@/lib/pos/types";
import { planPointExchange } from "@/lib/pos/point-exchange";
import { planPointDiscount, POINT_DISCOUNT_STEP, stepPointDiscount } from "@/lib/pos/point-discount";
import { PosPointsScanModal, type PosPointsHolderView } from "@/components/organizer/pos/PosPointsScanModal";
import { PosPaySheet, type PosPayDone } from "@/components/organizer/pos/PosPaySheet";
import {
  cancelPosTap,
  collectPosTap,
  getTapStage,
  resetTapStage,
  subscribeTapStage,
  hasSeenPosTapHowTo,
  isPosTapSupported,
  markPosTapHowToSeen,
  showPosTapHowTo,
} from "@/lib/native/pos-tap-to-pay";
import { MascotLoading } from "@/components/common/MascotLoading";
import { TapHowToSheet } from "@/components/organizer/tap-to-pay/TapToPayEnableCard";
import { isUnsupportedCardMessage, tapFailureMessage } from "@/components/organizer/tap-to-pay/TapAcceptedCards";

type DayEvent = {
  id: string;
  title: string;
  date?: string | null;
};

type ProductFormState = {
  id?: string;
  name: string;
  priceYen: string;
  category: PosCategoryId;
  imageUrl: string | null;
};

const EMPTY_FORM: ProductFormState = {
  name: "",
  priceYen: "",
  category: "food",
  imageUrl: null,
};

const PAYOUTS_HREF = "/organizer/settings/payouts";

/** 画面上の支払い選択。カードタッチは iOS アプリが必要なため、会計APIには送らない */
type PosPayChoice = PosPaymentMethod | "tap";

/** 合計より大きい、よく受け取るお札の金額（最大3つ） */
function quickCashAmounts(totalYen: number): number[] {
  const candidates = [
    Math.ceil(totalYen / 1000) * 1000,
    Math.ceil(totalYen / 5000) * 5000,
    Math.ceil(totalYen / 10000) * 10000,
  ];
  return [...new Set(candidates)].filter((v) => v > totalYen).slice(0, 3);
}

/** スマホ払い・カードタッチの支払い待ちで預かっているポイント（画面案 ⑧） */
type PendingPoints = { pointsUsed: number; discountYen: number; name: string };

function emptySummary(): PosSalesSummary {
  return {
    totalYen: 0,
    cashYen: 0,
    onlineYen: 0,
    saleCount: 0,
    platformFeeYen: 0,
    pointsDiscountYen: 0,
    byProduct: [],
  };
}

export function OrganizerPosPage() {
  const searchParams = useSearchParams();
  const { focus, toggleFocus } = usePosFocusMode();
  const role = useOrganizerRole();
  // カード・スマホ決済の返金は管理者以上（現金の取り消しはスタッフもできる）。役割の読み込み中は出さない
  const canRefundOnline = Boolean(role && roleAtLeast(role, "admin"));
  // 商品の登録・編集は編集者以上（データベースのルールと同じ）。スタッフには出さない
  const canEditProducts = Boolean(role && roleAtLeast(role, "editor"));
  const [events, setEvents] = useState<DayEvent[]>([]);
  const [eventId, setEventId] = useState<string>("");
  const [products, setProducts] = useState<PosProduct[]>([]);
  /** FREE の商品の上限（null は無制限） */
  const [productLimit, setProductLimit] = useState<number | null>(null);
  const [showProductLimit, setShowProductLimit] = useState(false);
  const [category, setCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<PosCartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<PosPayChoice>("cash");
  const paymentMethodState = paymentMethod;
  const [cashReceived, setCashReceived] = useState("");
  const [summary, setSummary] = useState<PosSalesSummary>(emptySummary());
  const [recentSales, setRecentSales] = useState<PosSale[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkingOut, setCheckingOut] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [productModal, setProductModal] = useState<"closed" | "create" | "edit">("closed");
  const [productModalHostReady, setProductModalHostReady] = useState(false);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [savingProduct, setSavingProduct] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [showSummaryDetail, setShowSummaryDetail] = useState(false);
  const [pendingOnline, setPendingOnline] = useState<{
    saleId: string;
    checkoutUrl: string;
    payYen: number;
    points: PendingPoints | null;
  } | null>(null);
  const [pendingTap, setPendingTap] = useState<{
    saleId: string;
    appLink: string;
    payYen: number;
    points: PendingPoints | null;
  } | null>(null);
  const [cancellingPending, setCancellingPending] = useState(false);
  /** 会計が終わったときの大きな表示（少しすると自動で閉じる） */
  const [payDone, setPayDone] = useState<PosPayDone | null>(null);
  const [stripeReady, setStripeReady] = useState(false);
  const [stripeSubmitted, setStripeSubmitted] = useState(false);
  const [stripeConfigured, setStripeConfigured] = useState(true);
  const [stripeStatusReady, setStripeStatusReady] = useState(false);
  const [posTapConfigured, setPosTapConfigured] = useState(false);
  /** カードタッチは、この iPhone アプリで使えるときだけ（部品・対応 iPhone・Apple の許可） */
  const [tapSupported, setTapSupported] = useState(false);
  const tapAvailable = posTapConfigured && tapSupported;
  /** かざし方の説明（Apple の画面を出せない古い iOS のとき、こちらで用意した説明を出す） */
  const [tapHowToFallback, setTapHowToFallback] = useState(false);
  /** 会計中の段階（準備中・かざす・処理中）。Apple の決まり 5.7・5.8 */
  const tapStage = useSyncExternalStore(subscribeTapStage, getTapStage, getTapStage);
  /** カードタッチがうまくいかなかったときの説明（もう一度かざせる） */
  const [tapProblem, setTapProblem] = useState<string | null>(null);
  /** 使えない種類のカードを読んだ：スマホ払いへの切りかえを出す */
  const [tapUnsupported, setTapUnsupported] = useState(false);
  const [switchingToWallet, setSwitchingToWallet] = useState(false);
  const [tapRunning, setTapRunning] = useState(false);
  const [refundingSaleId, setRefundingSaleId] = useState<string | null>(null);
  /**
   * スマホ：商品を直す・消すときだけの状態。売っている最中に鉛筆やごみ箱を押し間違えないよう、ふだんは出さない。
   * この状態のあいだは、商品を押すと注文に入れずに編集を開く。
   */
  const [editMode, setEditMode] = useState(false);
  const cartRef = useRef<HTMLElement | null>(null);
  const [cartInView, setCartInView] = useState(false);
  // イベントポイント：このイベントのレジで使えるか・読み取った人
  const [pointsAvail, setPointsAvail] = useState<{
    enabled: boolean;
    untilLabel?: string;
    mode: "exchange" | "discount";
    yenPerPoint: number;
    discountMaxYen: number | null;
  } | null>(null);
  const [pointsHolder, setPointsHolder] = useState<PosPointsHolderView | null>(null);
  /** 割引のとき：使うポイント（null：使えるだけ全部） */
  const [pointsToUse, setPointsToUse] = useState<number | null>(null);
  // 読み取る人が変わったら、使う量は「使えるだけ全部」に戻す
  useEffect(() => {
    setPointsToUse(null);
  }, [pointsHolder]);
  const [pointsScanOpen, setPointsScanOpen] = useState(false);

  useEffect(() => {
    setPointsHolder(null);
    setPointsAvail(null);
    if (!eventId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/organizer/pos/points?eventId=${encodeURIComponent(eventId)}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!cancelled && res.ok) {
          setPointsAvail({
            enabled: Boolean(json.enabled),
            untilLabel: json.untilLabel,
            mode: json.mode === "discount" ? "discount" : "exchange",
            yenPerPoint: Number(json.yenPerPoint) || 1,
            discountMaxYen: json.discountMaxYen == null ? null : Number(json.discountMaxYen),
          });
        }
      } catch {
        /* ポイントが確認できなくても、ふつうの会計はできる */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  useEffect(() => {
    if (!message || error) return;
    const timer = window.setTimeout(() => setMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [message, error]);

  const loadSales = useCallback(async (eid: string) => {
    const qs = eid ? `?eventId=${encodeURIComponent(eid)}` : "";
    const res = await fetch(`/api/organizer/pos/sales${qs}`, { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) return;
    setSummary(json.summary ?? emptySummary());
    setRecentSales(json.sales ?? []);
  }, []);

  const loadProducts = useCallback(async () => {
    const res = await fetch("/api/organizer/pos/products", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || "商品の取得に失敗しました");
    setProducts(json.products ?? []);
    setProductLimit(typeof json.productLimit === "number" ? json.productLimit : null);
  }, []);

  const loadStripeStatus = useCallback(async () => {
    const res = await fetch("/api/organizer/billing", { cache: "no-store" });
    const json = await res.json();
    if (!res.ok) return null;
    const ready = Boolean(json.organizer?.stripe_account_charges_enabled);
    const submitted = Boolean(json.organizer?.stripe_account_details_submitted);
    setStripeReady(ready);
    setStripeSubmitted(submitted);
    setStripeConfigured(json.stripeConnectConfigured !== false);
    setPosTapConfigured(Boolean(json.posTapConfigured));
    setStripeStatusReady(true);
    return { ready, submitted };
  }, []);

  useEffect(() => {
    setProductModalHostReady(true);
    let alive = true;
    void isPosTapSupported().then((ok) => alive && setTapSupported(ok));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (productModal === "closed") return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [productModal]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const evRes = await fetch("/api/organizer/day-events", { cache: "no-store" });
        const evJson = await evRes.json();
        if (cancelled) return;
        const list = (evJson.events ?? []) as DayEvent[];
        setEvents(list);
        // ?event= で来たとき（掲載管理のイベントの操作・当日の受付から）は、そのイベントの売上として開く
        const wanted = new URLSearchParams(window.location.search).get("event");
        const initialEvent = (wanted && list.find((e) => e.id === wanted)?.id) || list[0]?.id || "";
        setEventId(initialEvent);
        await Promise.all([loadProducts(), loadSales(initialEvent), loadStripeStatus()]);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "読み込みに失敗しました");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadProducts, loadSales, loadStripeStatus]);

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    (async () => {
      try {
        await loadSales(eventId);
        if (!cancelled) setCart([]);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "読み込みに失敗しました");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [eventId]); // eslint-disable-line react-hooks/exhaustive-deps -- reload sales on event change only

  useEffect(() => {
    const paid = searchParams.get("paid");
    const saleId = searchParams.get("saleId");
    if (paid === "1" && saleId) {
      setMessage("スマホ決済が完了しました。");
      setCart([]);
      setPendingOnline(null);
      setPendingTap(null);
      void loadSales(eventId);
    }

    const connected = searchParams.get("connected");
    const refresh = searchParams.get("refresh");
    if (connected === "1") {
      void (async () => {
        const status = await loadStripeStatus();
        setPaymentMethod("online");
        if (status?.ready) {
          setMessage("スマホ決済の受取設定が完了しました。");
        } else if (status?.submitted) {
          setMessage("情報を送りました。審査が終わるまで、現金で会計できます。");
        } else {
          setMessage("設定がまだ完了していません。売上受取設定から続きを行ってください。");
        }
      })();
    } else if (refresh === "1") {
      setMessage("設定が途中です。売上受取設定から続きを行ってください。");
      setPaymentMethod("online");
      void loadStripeStatus();
    }
  }, [searchParams, eventId, loadSales, loadStripeStatus]);

  useEffect(() => {
    const pending = pendingOnline ?? pendingTap;
    if (!pending) return;
    const saleId = pending.saleId;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/organizer/pos/sales/${saleId}`, { cache: "no-store" });
        const json = await res.json();
        if (res.ok && json.sale?.status === "paid") {
          setPayDone({
            saleId,
            method: pendingTap ? "tap" : "online",
            payYen: pending.payYen,
            changeYen: null,
            pointsUsed: pending.points?.pointsUsed ?? 0,
          });
          setCart([]);
          setCashReceived("");
          setPointsHolder(null);
          setPendingOnline(null);
          setPendingTap(null);
          await loadSales(eventId);
        } else if (res.ok && json.sale?.status === "cancelled") {
          // 決済ページが切れた・カードタッチが取り消された（ポイントはサーバーで戻している）
          const used = Number(json.sale.pointsUsed) || 0;
          setMessage(`支払いが行われなかったため、会計を取り消しました。${used > 0 ? `${used}ptを戻しました。` : ""}`);
          setPendingOnline(null);
          setPendingTap(null);
          await loadSales(eventId);
        }
      } catch {
        /* ignore poll errors */
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [pendingOnline, pendingTap, eventId, loadSales]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (category !== "all" && p.category !== category) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, category, query]);

  const subtotal = useMemo(
    () => cart.reduce((sum, line) => sum + line.unitPriceYen * line.quantity, 0),
    [cart]
  );
  const itemCount = useMemo(() => cart.reduce((sum, line) => sum + line.quantity, 0), [cart]);
  const isDiscount = pointsAvail?.mode === "discount";
  // 交換：商品ごとに ¥0 にする（画面案 ③）
  const pointsPlan = useMemo(
    () => (pointsHolder && !isDiscount ? planPointExchange(cart, pointsHolder.balance) : null),
    [cart, pointsHolder, isDiscount]
  );
  // 割引：お会計全体から引く（画面案 ⑥）
  const discountPlan = useMemo(
    () =>
      pointsHolder && pointsAvail && isDiscount
        ? planPointDiscount(
            subtotal,
            pointsHolder.balance,
            { yenPerPoint: pointsAvail.yenPerPoint, maxYen: pointsAvail.discountMaxYen },
            pointsToUse
          )
        : null,
    [subtotal, pointsHolder, pointsAvail, isDiscount, pointsToUse]
  );
  const pointsUsed = pointsPlan?.pointsUsed ?? discountPlan?.pointsUsed ?? 0;
  const exchangeByProduct = useMemo(
    () => new Map((pointsPlan?.lines ?? []).filter((l) => l.units > 0).map((l) => [l.productId, l])),
    [pointsPlan]
  );
  /** ポイントで交換・割引したあとに払うお金 */
  const payYen = pointsPlan ? pointsPlan.payYen : discountPlan ? discountPlan.payYen : subtotal;
  // ポイントだけで払える（¥0）ときは、スマホ払い・カードタッチではなく現金の ¥0 会計にする
  const pointsBlockNonCash = pointsUsed > 0 && payYen <= 0 && paymentMethod !== "cash";
  const qtyByProduct = useMemo(
    () => new Map(cart.map((line) => [line.productId, line.quantity])),
    [cart]
  );

  // 空欄は「ちょうど」として扱い、毎回入力しなくても会計できるようにする
  const cashEntered = cashReceived !== "";
  const cashReceivedNum = cashEntered ? Number(cashReceived) : payYen;
  const changeYen = Math.max(0, cashReceivedNum - payYen);
  const cashShortYen = Math.max(0, payYen - cashReceivedNum);
  const quickCash = useMemo(() => quickCashAmounts(payYen), [payYen]);

  const hasCart = cart.length > 0;
  useEffect(() => {
    const el = cartRef.current;
    if (!el || !hasCart) return;
    const observer = new IntersectionObserver(
      ([entry]) => setCartInView(entry.isIntersecting),
      { threshold: 0.35 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasCart]);

  function scrollToCart() {
    cartRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function addToCart(product: PosProduct) {
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === product.id);
      if (existing) {
        return prev.map((l) =>
          l.productId === product.id ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          unitPriceYen: product.priceYen,
          imageUrl: product.imageUrl,
          pointPrice: product.pointPrice ?? null,
          quantity: 1,
        },
      ];
    });
    setError(null);
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((l) =>
          l.productId === productId ? { ...l, quantity: l.quantity + delta } : l
        )
        .filter((l) => l.quantity > 0)
    );
  }

  function clearCart() {
    setCart([]);
    setCashReceived("");
    setPointsHolder(null);
    setError(null);
  }

  async function handleRefund(sale: PosSale) {
    if (refundingSaleId || sale.status !== "paid") return;
    const methodLabel =
      sale.paymentMethod === "cash"
        ? "現金"
        : sale.paymentMethod === "tap"
          ? "iPhone のタッチ決済"
          : "スマホ決済";
    const pointsNote = sale.pointsUsed > 0 ? `\n使った${sale.pointsUsed}ptは、お客様に戻します。` : "";
    const ok = window.confirm(
      (sale.paymentMethod === "cash"
        ? sale.totalYen > 0
          ? `${formatYen(sale.totalYen)}の現金会計を返金済みにします。お客様へ現金をお戻しのうえ、よろしいですか？`
          : "ポイントで交換した会計を取り消します。よろしいですか？"
        : `${formatYen(sale.totalYen)}の${methodLabel}決済を全額返金します。よろしいですか？`) + pointsNote
    );
    if (!ok) return;

    setRefundingSaleId(sale.id);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch(`/api/organizer/pos/sales/${sale.id}/refund`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "返金に失敗しました");
        return;
      }
      setMessage(json.message || "返金が完了しました");
      await loadSales(eventId);
      setShowSummaryDetail(true);
    } catch {
      setError("返金に失敗しました。時間をおいてもう一度お試しください。");
    } finally {
      setRefundingSaleId(null);
    }
  }

  function pendingPointsOf(json: { points?: { pointsUsed?: number; discountYen?: number } | null }): PendingPoints | null {
    const used = Number(json.points?.pointsUsed) || 0;
    if (used <= 0) return null;
    return { pointsUsed: used, discountYen: Number(json.points?.discountYen) || 0, name: pointsHolder?.name ?? "お客様" };
  }

  /** 支払い待ちを「やめる」。Stripe 側で支払いを止めてから、会計を取り消してポイントを戻す */
  async function cancelPending(): Promise<"cancelled" | "paid" | "failed"> {
    const pending = pendingOnline ?? pendingTap;
    if (!pending || cancellingPending) return "failed";
    setCancellingPending(true);
    if (pendingTap) await cancelPosTap();
    setTapProblem(null);
    setTapUnsupported(false);
    setError(null);
    try {
      const res = await fetch(`/api/organizer/pos/sales/${pending.saleId}/cancel`, { method: "POST" });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "やめる処理に失敗しました。もう一度押してください。");
        return "failed";
      }
      if (json.outcome === "paid") {
        setMessage("お支払いはもう終わっていました。");
        setCart([]);
        setCashReceived("");
        setPointsHolder(null);
      } else {
        setMessage(json.message || "支払いをやめました。");
      }
      setPendingOnline(null);
      setPendingTap(null);
      await loadSales(eventId);
      return json.outcome === "paid" ? "paid" : "cancelled";
    } catch {
      setError("やめる処理に失敗しました。もう一度押してください。");
      return "failed";
    } finally {
      setCancellingPending(false);
    }
  }

  /** 使えないカードのとき：今のタッチ決済の会計をやめて、同じ品物でスマホ払いの QR を出す */
  async function switchTapToWallet() {
    if (switchingToWallet) return;
    setSwitchingToWallet(true);
    try {
      const outcome = await cancelPending();
      if (outcome !== "cancelled") return;
      setPaymentMethod("online");
      setMessage(null);
      await handleCheckout("online");
    } finally {
      setSwitchingToWallet(false);
    }
  }

  /** かざし方の説明を出す（Apple の決まり：はじめてカードタッチを使う前に見せる。あとからも開ける） */
  async function openTapHowTo() {
    markPosTapHowToSeen();
    const shown = await showPosTapHowTo();
    if (!shown) setTapHowToFallback(true);
  }

  function chooseTap() {
    setPaymentMethod("tap");
    if (!hasSeenPosTapHowTo()) void openTapHowTo();
  }

  /** この iPhone でカードを読む。払えたらすぐ「終わりました」を出す（売上の記録は Stripe の知らせで付く） */
  async function runTap(pending: { saleId: string; payYen: number; points: PendingPoints | null }) {
    setTapProblem(null);
    setTapUnsupported(false);
    resetTapStage();
    setTapRunning(true);
    const result = await collectPosTap(pending.saleId);
    setTapRunning(false);
    if (result.status === "paid") {
      setPayDone({ saleId: pending.saleId, method: "tap", payYen: pending.payYen, changeYen: null, pointsUsed: pending.points?.pointsUsed ?? 0 });
      setCart([]);
      setCashReceived("");
      setPointsHolder(null);
      setPendingTap(null);
      void loadSales(eventId);
    } else if (result.code === "tos_not_accepted") {
      setTapProblem("iPhone のタッチ決済がまだ有効になっていません。オーナーか管理者に「設定 → iPhone のタッチ決済」から有効にしてもらってください。いまはほかの払い方を使ってください。");
    } else if (result.code === "tos_canceled" || result.code === "tos_icloud") {
      setTapProblem(
        result.code === "tos_icloud"
          ? "Apple の利用規約に同意するには、この iPhone で Apple アカウントにサインインしてください。"
          : "Apple の利用規約に同意すると、iPhone のタッチ決済が使えます。もう一度押して同意してください。"
      );
    } else if (result.status === "canceled") {
      setTapProblem("カードの読み取りを止めました。もう一度かざすか、やめてください。");
    } else {
      setTapProblem(tapFailureMessage(result.message));
      setTapUnsupported(isUnsupportedCardMessage(result.message));
    }
  }

  async function handleCheckout(methodOverride?: PosPayChoice) {
    const paymentMethod = methodOverride ?? paymentMethodState;
    if (cart.length === 0 || checkingOut) return;
    if (pointsBlockNonCash) {
      setError("ポイントだけで払えるので、お支払い方法を現金にしてください（お預かり ¥0）。");
      return;
    }
    if ((paymentMethod === "online" || paymentMethod === "tap") && !stripeReady) {
      setError("カード・タッチ決済には受取設定が必要です。売上受取設定から設定してください。");
      return;
    }
    setCheckingOut(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/organizer/pos/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentMethod,
          eventId: eventId || null,
          lines: cart.map((l) => ({ productId: l.productId, quantity: l.quantity })),
          cashReceivedYen: paymentMethod === "cash" ? cashReceivedNum : undefined,
          pointsQr: pointsUsed > 0 && pointsHolder ? pointsHolder.qr : undefined,
          pointsToUse: pointsUsed > 0 && discountPlan ? discountPlan.pointsUsed : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "会計に失敗しました");
        return;
      }

      if (paymentMethod === "cash") {
        const used = Number(json.sale.pointsUsed) || 0;
        setPayDone({
          saleId: json.sale.id as string,
          method: "cash",
          payYen: Number(json.sale.totalYen) || 0,
          changeYen: json.sale.cashChangeYen == null ? null : Number(json.sale.cashChangeYen),
          pointsUsed: used,
        });
        clearCart();
        await loadSales(eventId);
      } else if (paymentMethod === "tap") {
        const appLink = json.appLink as string;
        const next = { saleId: json.sale.id as string, appLink, payYen: Number(json.sale.totalYen) || 0, points: pendingPointsOf(json) };
        setPendingTap(next);
        void runTap(next);
      } else {
        const url = json.checkoutUrl as string;
        setPendingOnline({ saleId: json.sale.id, checkoutUrl: url, payYen: Number(json.sale.totalYen) || 0, points: pendingPointsOf(json) });
      }
    } catch {
      setError("会計に失敗しました");
    } finally {
      setCheckingOut(false);
    }
  }

  function openCreateProduct() {
    if (productLimit !== null && products.length >= productLimit) {
      setShowProductLimit(true);
      return;
    }
    setForm({ ...EMPTY_FORM });
    setProductModal("create");
  }

  function openEditProduct(product: PosProduct) {
    setForm({
      id: product.id,
      name: product.name,
      priceYen: String(product.priceYen),
      category: product.category,
      imageUrl: product.imageUrl,
    });
    setProductModal("edit");
  }

  async function uploadImage(file: File) {
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/organizer/pos/images", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "画像のアップロードに失敗しました");
        return;
      }
      setForm((f) => ({ ...f, imageUrl: json.url }));
    } finally {
      setUploading(false);
    }
  }

  async function saveProduct() {
    if (savingProduct) return;
    const name = form.name.trim();
    const priceYen = Number(form.priceYen);
    if (!name) {
      setError("商品名を入力してください");
      return;
    }
    if (!Number.isFinite(priceYen) || priceYen < 0) {
      setError("価格を正しく入力してください");
      return;
    }
    setSavingProduct(true);
    setError(null);
    try {
      if (productModal === "edit" && form.id) {
        const res = await fetch(`/api/organizer/pos/products/${form.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            priceYen,
            category: form.category,
            imageUrl: form.imageUrl,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "更新に失敗しました");
          return;
        }
      } else {
        const res = await fetch("/api/organizer/pos/products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name,
            priceYen,
            category: form.category,
            imageUrl: form.imageUrl,
          }),
        });
        const json = await res.json();
        if (!res.ok) {
          if (json.code === "PRODUCT_LIMIT") {
            setProductModal("closed");
            setShowProductLimit(true);
            return;
          }
          setError(json.error || "登録に失敗しました");
          return;
        }
      }
      setProductModal("closed");
      await loadProducts();
      setMessage(productModal === "edit" ? "商品を更新しました" : "商品を登録しました");
    } finally {
      setSavingProduct(false);
    }
  }

  async function removeProduct(productId: string) {
    if (!window.confirm("この商品を削除しますか？")) return;
    const res = await fetch(`/api/organizer/pos/products/${productId}`, { method: "DELETE" });
    if (!res.ok) {
      const json = await res.json();
      setError(json.error || "削除に失敗しました");
      return;
    }
    setCart((prev) => prev.filter((l) => l.productId !== productId));
    await loadProducts();
  }

  if (loading) {
    return (
      <div className="org-pos" aria-busy>
        <MascotLoading label="レジを準備しています…" />
      </div>
    );
  }

  return (
    <div className={cn("org-pos", focus && "is-focus")} data-pos-focus={focus ? "true" : "false"}>
      <header className="org-pos__topbar">
        <div className="org-pos__topbar-lead">
          <h1 className="org-pos__title">レジ・当日販売</h1>
          <button
            type="button"
            className="org-pos__focus-btn"
            onClick={toggleFocus}
            aria-pressed={focus}
          >
            {focus ? (
              <Minimize2 className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden />
            ) : (
              <Maximize2 className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden />
            )}
            {focus ? "全画面を終了" : "全画面"}
          </button>
        </div>
        <div className="org-pos__event">
          <label htmlFor="pos-event" className="org-pos__event-label">
            売上を記録するイベント
          </label>
          <select
            id="pos-event"
            className="org-pos__event-select"
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
          >
            <option value="">指定しない</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.title}
                {ev.date ? `（${ev.date}）` : ""}
              </option>
            ))}
          </select>
        </div>
      </header>

      {stripeStatusReady && !stripeReady && (
        <div
          className={cn(
            "org-pos__setup",
            stripeSubmitted && "is-pending",
            !stripeConfigured && "is-muted"
          )}
          role="status"
        >
          <div className="org-pos__setup-icon" aria-hidden>
            {stripeSubmitted ? (
              <CreditCard className="h-4 w-4" strokeWidth={1.9} />
            ) : (
              <QrCode className="h-4 w-4" strokeWidth={1.9} />
            )}
          </div>
          <p className="org-pos__setup-title">
            {!stripeConfigured
              ? "いまスマホ決済は使えません。現金なら会計できます。"
              : stripeSubmitted
                ? "審査中です。終わるまで現金で会計できます。"
                : "受取設定をすると、カード・スマホ払いで会計できます"}
          </p>
          {stripeConfigured && (
            <div className="org-pos__setup-actions">
              <Link href={PAYOUTS_HREF} className="org-pos__setup-btn">
                {stripeSubmitted ? "設定を確認" : "受取設定をはじめる"}
              </Link>
            </div>
          )}
        </div>
      )}

      {(message || error) && (
        <div
          className={cn("org-pos__banner", error ? "is-error" : "is-ok")}
          role="status"
        >
          <div className="org-pos__banner-body">
            <span>{error ?? message}</span>
          </div>
          <button
            type="button"
            className="org-pos__banner-close"
            onClick={() => {
              setMessage(null);
              setError(null);
            }}
            aria-label="閉じる"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {tapHowToFallback ? <TapHowToSheet onClose={() => setTapHowToFallback(false)} /> : null}

      {pendingTap ? (
        <PosPaySheet
          mode="tap"
          payYen={pendingTap.payYen}
          tapProblem={tapProblem}
          tapRunning={tapRunning}
          tapStage={tapRunning ? tapStage : null}
          onRetry={() => void runTap(pendingTap)}
          onSwitchToWallet={tapUnsupported && stripeReady ? () => void switchTapToWallet() : null}
          switching={switchingToWallet}
          saleId={pendingTap.saleId}
          cancelling={cancellingPending}
          cancelLabel={pendingTap.points ? "やめてポイントを戻す" : "やめる"}
          onCancel={() => void cancelPending()}
        >
          <PendingPointsNote payYen={pendingTap.payYen} points={pendingTap.points} />
        </PosPaySheet>
      ) : pendingOnline ? (
        <PosPaySheet
          mode="online"
          payYen={pendingOnline.payYen}
          checkoutUrl={pendingOnline.checkoutUrl}
          cancelling={cancellingPending}
          cancelLabel={pendingOnline.points ? "やめてポイントを戻す" : "やめる"}
          onCancel={() => void cancelPending()}
        >
          <PendingPointsNote payYen={pendingOnline.payYen} points={pendingOnline.points} />
        </PosPaySheet>
      ) : payDone ? (
        <PosPaySheet mode="done" done={payDone} onClose={() => setPayDone(null)} />
      ) : null}

      <section
        className={cn("org-pos__summary", showSummaryDetail && "is-open")}
        aria-labelledby="pos-summary-heading"
      >
        <div className="org-pos__summary-head">
          <h2 id="pos-summary-heading" className="org-pos__summary-title">
            今日の売上
          </h2>
          <span className="org-pos__summary-total">{formatYen(summary.totalYen)}</span>
          <span className="org-pos__summary-count">{summary.saleCount}件</span>
          <button
            type="button"
            className="org-pos__text-btn"
            aria-expanded={showSummaryDetail}
            onClick={() => setShowSummaryDetail((v) => !v)}
          >
            {showSummaryDetail ? "閉じる" : "詳細"}
          </button>
        </div>
        {showSummaryDetail && (
          <div className="org-pos__summary-detail">
            <dl className="org-pos__breakdown">
              <div>
                <dt>現金</dt>
                <dd>{formatYen(summary.cashYen)}</dd>
              </div>
              <div>
                <dt>カード・スマホ</dt>
                <dd>{formatYen(summary.onlineYen)}</dd>
              </div>
            </dl>
            {summary.pointsDiscountYen > 0 ? (
              <p className="org-pos__fee">
                ポイント割引: −{formatYen(summary.pointsDiscountYen)}（商品ごとの金額は割引前）
              </p>
            ) : null}

            <h3 className="org-pos__detail-heading">商品ごと</h3>
            {summary.byProduct.length > 0 ? (
              <ul className="org-pos__by-product">
                {summary.byProduct.map((row) => (
                  <li key={`${row.productId ?? row.productName}`}>
                    <span>{row.productName}</span>
                    <span>
                      {row.quantity}点 / {formatYen(row.totalYen)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="org-pos__muted">まだ売上がありません</p>
            )}

            {recentSales.length > 0 && (
              <>
                <h3 className="org-pos__detail-heading">今日の会計</h3>
                <ul className="org-pos__history">
                  {recentSales.slice(0, 12).map((sale) => {
                    const isRefunded = sale.status === "refunded";
                    const isRefunding = refundingSaleId === sale.id;
                    const itemsText = (sale.items ?? [])
                      .map((it) => `${it.productName}×${it.quantity}`)
                      .join("・");
                    return (
                      <li key={sale.id} className={cn(isRefunded && "is-refunded")}>
                        <div className="org-pos__history-body">
                          <div className="org-pos__history-main">
                            <span className="org-pos__history-method">
                              {sale.paymentMethod === "cash"
                                ? "現金"
                                : sale.paymentMethod === "tap"
                                  ? "iPhone のタッチ決済"
                                  : "スマホ払い"}
                              {isRefunded ? <span className="org-pos__history-badge">返金済み</span> : null}
                            </span>
                            <span className="org-pos__history-amount">{formatYen(sale.totalYen)}</span>
                          </div>
                          <div className="org-pos__history-sub">
                            <span className="org-pos__history-items">
                              {itemsText}
                              {sale.pointsUsed > 0
                                ? `${itemsText ? " · " : ""}${sale.pointsUsed}pt${sale.pointsDiscountYen > 0 ? `（−${formatYen(sale.pointsDiscountYen)}）` : ""}`
                                : ""}
                            </span>
                            <span className="org-pos__muted">
                              {sale.paidAt
                                ? new Date(sale.paidAt).toLocaleTimeString("ja-JP", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                : ""}
                            </span>
                          </div>
                        </div>
                        {sale.status === "paid" && (sale.paymentMethod === "cash" || canRefundOnline) ? (
                          <button
                            type="button"
                            className="org-pos__refund-btn"
                            disabled={isRefunding || refundingSaleId != null}
                            onClick={() => void handleRefund(sale)}
                          >
                            {isRefunding ? "返金中…" : "返金"}
                          </button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            <p className="org-pos__fee org-pos__fee--foot">
              手数料（カード・スマホ／Stripe の決済手数料を含む）: {formatYen(summary.platformFeeYen)}
            </p>
            <Link href="/organizer/pos/history" className="org-pos__history-link">
              これまでの売上・CSV →
            </Link>
          </div>
        )}
      </section>

      <div className="org-pos__layout">
        <section className="org-pos__catalog" aria-labelledby="pos-catalog-heading">
          <div className="org-pos__catalog-head">
            <div className="org-pos__catalog-title-row">
              <h2 id="pos-catalog-heading">商品を選択</h2>
              {products.length > 0 && canEditProducts && (
                <button
                  type="button"
                  className={cn("org-pos__edit-toggle", editMode && "is-active")}
                  aria-pressed={editMode}
                  onClick={() => setEditMode((v) => !v)}
                >
                  {editMode ? "編集をおわる" : (
                    <>
                      <Pencil className="h-3.5 w-3.5" aria-hidden />
                      編集
                    </>
                  )}
                </button>
              )}
            </div>
            <div className={cn("org-pos__catalog-actions", products.length <= 8 && "is-few")}>
              {products.length > 0 && (
                <label className="org-pos__search">
                  <Search className="h-4 w-4" aria-hidden />
                  <input
                    type="search"
                    placeholder="商品を検索"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
              )}
              {canEditProducts && (
                <button type="button" className="org-pos__add-product" onClick={openCreateProduct}>
                  <Plus className="h-4 w-4" />
                  商品を追加
                  {productLimit !== null ? (
                    <span className="ml-0.5 text-[11px] font-semibold opacity-70">
                      {Math.min(products.length, productLimit)}/{productLimit}
                    </span>
                  ) : null}
                </button>
              )}
            </div>
          </div>

          {canEditProducts && productLimit !== null && showProductLimit && (
            <div className="relative my-2 rounded-[14px] border border-[#e6d29b] bg-[#fbf6e8] px-3.5 py-3 pr-9">
              <button
                type="button"
                aria-label="閉じる"
                onClick={() => setShowProductLimit(false)}
                className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full text-[#8a7440]"
              >
                ×
              </button>
              <p className="text-[13px] leading-relaxed text-[#5c4a1a]">
                FREE プランで登録できる商品は {productLimit} 個までです。STANDARD プランにすると、商品をいくつでも登録できます。会計はこのまま使えます。
              </p>
              <Link
                href="/organizer/settings/plan"
                className="mt-2 inline-flex h-9 items-center rounded-full bg-[#1f7a4a] px-4 text-[13px] font-bold text-white"
              >
                STANDARD プランを見る
              </Link>
            </div>
          )}

          {new Set(products.map((p) => p.category)).size > 1 && (
            <div className="org-pos__cats" role="tablist" aria-label="カテゴリ">
              {POS_CATEGORIES.filter((c) => c.id === "all" || products.some((p) => p.category === c.id)).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={category === c.id}
                  className={cn("org-pos__cat", category === c.id && "is-active")}
                  onClick={() => setCategory(c.id)}
                >
                  {c.label}
                </button>
              ))}
            </div>
          )}

          {filteredProducts.length === 0 ? (
            <div className="org-pos__empty">
              {products.length === 0 ? (
                <>
                  <p className="org-pos__empty-title">まだ商品がありません</p>
                  <p className="org-pos__empty-lead">
                    一度登録すれば、次のイベントでもそのまま使えます。
                  </p>
                  <button type="button" className="org-pos__add-product" onClick={openCreateProduct}>
                    <Plus className="h-4 w-4" />
                    最初の商品を登録
                  </button>
                </>
              ) : (
                <p className="org-pos__empty-title">この条件の商品はありません</p>
              )}
            </div>
          ) : (
            <>
            {editMode && (
              <p className="org-pos__edit-note">商品を押すと編集できます。ごみ箱で削除します。</p>
            )}
            <ul className={cn("org-pos__grid", editMode && "is-editing")}>
              {filteredProducts.map((product) => (
                <li key={product.id}>
                  <div
                    className={cn(
                      "org-pos__product",
                      qtyByProduct.has(product.id) && "is-in-cart"
                    )}
                  >
                    <button
                      type="button"
                      className="org-pos__product-main"
                      onClick={() => (editMode ? openEditProduct(product) : addToCart(product))}
                    >
                      <div className={cn("org-pos__product-img", !product.imageUrl && "is-noimg")}>
                        {qtyByProduct.has(product.id) && (
                          <span className="org-pos__product-qty" aria-label="注文数">
                            {qtyByProduct.get(product.id)}
                          </span>
                        )}
                        {product.imageUrl ? (
                          <Image
                            src={product.imageUrl}
                            alt=""
                            width={160}
                            height={160}
                            className="h-full w-full object-cover"
                            unoptimized
                          />
                        ) : (
                          <span className="org-pos__product-placeholder">{product.name.slice(0, 1)}</span>
                        )}
                      </div>
                      <span className="org-pos__product-name">{product.name}</span>
                      <span className="org-pos__product-price">{formatYen(product.priceYen)}</span>
                    </button>
                    <div className="org-pos__product-tools">
                      <button
                        type="button"
                        aria-label="編集"
                        onClick={() => openEditProduct(product)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="削除"
                        onClick={() => void removeProduct(product.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            </>
          )}
        </section>

        {products.length > 0 && (
        <aside
          ref={cartRef}
          className={cn("org-pos__cart", cart.length === 0 && "is-empty")}
          aria-labelledby="pos-cart-heading"
        >
          <div className="org-pos__cart-head">
            <h2 id="pos-cart-heading">
              ご注文内容
              {itemCount > 0 && <span className="org-pos__cart-count">{itemCount}点</span>}
            </h2>
            {cart.length > 0 && (
              <button
                type="button"
                className="org-pos__icon-btn"
                onClick={clearCart}
                aria-label="注文を取消"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>

          {cart.length === 0 ? (
            <p className="org-pos__cart-empty">商品をタップすると、ここに入ります</p>
          ) : (
            <>
              <ul className="org-pos__cart-list">
                {cart.map((line) => (
                  <li key={line.productId} className="org-pos__cart-line">
                    <div className="org-pos__cart-thumb">
                      {line.imageUrl ? (
                        <Image
                          src={line.imageUrl}
                          alt=""
                          width={48}
                          height={48}
                          className="h-full w-full object-cover"
                          unoptimized
                        />
                      ) : (
                        <span>{line.name.slice(0, 1)}</span>
                      )}
                    </div>
                    <div className="org-pos__cart-meta">
                      <span className="org-pos__cart-name">{line.name}</span>
                      {exchangeByProduct.has(line.productId) ? (
                        <span className="org-pos__pt-chip">
                          {exchangeByProduct.get(line.productId)!.units < line.quantity
                            ? `${exchangeByProduct.get(line.productId)!.units}点を`
                            : ""}
                          {exchangeByProduct.get(line.productId)!.points}ptで交換
                        </span>
                      ) : (
                        <span className="org-pos__muted">
                          {formatYen(line.unitPriceYen)}
                          {pointsHolder && !isDiscount && line.pointPrice ? ` ・ ${line.pointPrice}pt` : ""}
                        </span>
                      )}
                    </div>
                    <div className="org-pos__qty">
                      <button type="button" onClick={() => updateQty(line.productId, -1)} aria-label="減らす">
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span>{line.quantity}</span>
                      <button type="button" onClick={() => updateQty(line.productId, 1)} aria-label="増やす">
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {exchangeByProduct.has(line.productId) ? (
                      <span className="org-pos__cart-line-total is-exchanged">
                        <s>{formatYen(line.unitPriceYen * line.quantity)}</s>
                        {formatYen(exchangeByProduct.get(line.productId)!.payYen)}
                      </span>
                    ) : (
                      <span className="org-pos__cart-line-total">
                        {formatYen(line.unitPriceYen * line.quantity)}
                      </span>
                    )}
                  </li>
                ))}
              </ul>

              <div className="org-pos__cart-footer">
                {discountPlan && discountPlan.pointsUsed > 0 ? (
                  <div className="org-pos__discount-rows">
                    <p>
                      <span>小計</span>
                      <span>{formatYen(subtotal)}</span>
                    </p>
                    <p className="is-discount">
                      <span>ポイント割引（{discountPlan.pointsUsed}pt）</span>
                      <span>−{formatYen(discountPlan.discountYen)}</span>
                    </p>
                  </div>
                ) : null}
                <div className="org-pos__total">
                  <span>{pointsUsed > 0 ? "お支払い" : "合計"}</span>
                  <strong>{formatYen(payYen)}</strong>
                </div>

                {pointsAvail?.enabled && (
                  <div className="org-pos__points">
                    <div className="org-pos__points-head">
                      <Sparkles className="h-4 w-4" aria-hidden />
                      <span className="org-pos__points-title">ポイントを使う</span>
                      {pointsHolder ? <span className="org-pos__points-badge">読み取り済み</span> : null}
                    </div>
                    {pointsHolder ? (
                      <>
                        <div className="org-pos__points-holder">
                          <span className="org-pos__points-avatar" aria-hidden>
                            {pointsHolder.name.slice(0, 1)}
                          </span>
                          <span className="org-pos__points-who">
                            <strong>{pointsHolder.name} さん</strong>
                            <span>持っているポイント {pointsHolder.balance}pt</span>
                          </span>
                          <span className="org-pos__points-after">
                            <span>使ったあと</span>
                            <strong>{pointsHolder.balance - pointsUsed}pt</strong>
                          </span>
                        </div>
                        {discountPlan && discountPlan.maxPoints > 0 ? (
                          <div className="org-pos__points-amount">
                            <span className="org-pos__points-amount-label">使うポイント</span>
                            <div className="org-pos__points-stepper">
                              <button
                                type="button"
                                aria-label={`${POINT_DISCOUNT_STEP}pt減らす`}
                                disabled={discountPlan.pointsUsed <= 0}
                                onClick={() => setPointsToUse(stepPointDiscount(discountPlan.pointsUsed, discountPlan.maxPoints, -1))}
                              >
                                <Minus className="h-4 w-4" aria-hidden />
                              </button>
                              <strong aria-live="polite">
                                {discountPlan.pointsUsed}
                                <small>pt</small>
                              </strong>
                              <button
                                type="button"
                                aria-label={`${POINT_DISCOUNT_STEP}pt増やす`}
                                disabled={discountPlan.pointsUsed >= discountPlan.maxPoints}
                                onClick={() => setPointsToUse(stepPointDiscount(discountPlan.pointsUsed, discountPlan.maxPoints, 1))}
                              >
                                <Plus className="h-4 w-4" aria-hidden />
                              </button>
                            </div>
                            <span className="org-pos__points-amount-hint">
                              {discountPlan.pointsUsed < discountPlan.maxPoints
                                ? `最大 ${discountPlan.maxPoints}pt まで使えます`
                                : discountPlan.cappedByLimit && pointsAvail?.discountMaxYen != null
                                  ? `1回の上限 ${formatYen(pointsAvail.discountMaxYen)} まで使っています`
                                  : "使えるだけ使っています"}
                            </span>
                          </div>
                        ) : null}
                        <p className="org-pos__points-note">
                          {discountPlan
                            ? discountPlan.maxPoints > 0
                              ? `1pt＝${pointsAvail?.yenPerPoint ?? 1}円でお会計から引きます。`
                              : pointsHolder.balance <= 0
                                ? "このイベントのポイントがありません。"
                                : "お会計が少ないため、ポイントを使えません。"
                            : pointsUsed > 0
                              ? "交換できる商品が「ポイントで交換」になりました。"
                              : pointsPlan?.hasExchangeable
                                ? "ポイントが足りないため、交換できる商品がありません。"
                                : "カートに、ポイントで交換できる商品がありません。"}
                          {pointsBlockNonCash ? " ポイントだけで払えるので、お支払い方法は現金にしてください。" : ""}
                        </p>
                        <div className="org-pos__points-actions">
                          <button type="button" className="org-pos__points-rescan" onClick={() => setPointsScanOpen(true)}>
                            <ScanLine className="h-4 w-4" aria-hidden />
                            別の人を読み取る
                          </button>
                          <button type="button" className="org-pos__points-off" onClick={() => setPointsHolder(null)}>
                            使わない
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p className="org-pos__points-note org-pos__points-note--intro">
                          参加パスのQRを読み取ると、このイベントのポイントが出ます。
                          {isDiscount
                            ? `1pt＝${pointsAvail.yenPerPoint}円でお会計から引きます${pointsAvail.discountMaxYen != null ? `（1回 ${formatYen(pointsAvail.discountMaxYen)} まで）` : ""}。`
                            : "交換できる商品が自動で「ポイントで交換」になります。"}
                          {pointsAvail.untilLabel ? `（${pointsAvail.untilLabel}）` : ""}
                        </p>
                        <button type="button" className="org-pos__points-rescan" onClick={() => setPointsScanOpen(true)}>
                          <ScanLine className="h-4 w-4" aria-hidden />
                          参加パスを読み取る
                        </button>
                      </>
                    )}
                  </div>
                )}

                <fieldset className="org-pos__pay">
                  <legend>お支払い方法</legend>
                  <div className="org-pos__pay-options">
                    {/* Apple の決まり：iPhone のタッチ決済は支払い方法の一番上に（アイコンは使わない） */}
                    {tapAvailable ? (
                      <button
                        type="button"
                        className={cn("org-pos__pay-opt org-pos__pay-opt--tap", paymentMethod === "tap" && "is-active")}
                        onClick={chooseTap}
                      >
                        iPhone のタッチ決済
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={cn("org-pos__pay-opt", paymentMethod === "cash" && "is-active")}
                      onClick={() => setPaymentMethod("cash")}
                    >
                      <Banknote className="h-4 w-4" />
                      現金
                    </button>
                    <button
                      type="button"
                      className={cn("org-pos__pay-opt", paymentMethod === "online" && "is-active")}
                      onClick={() => setPaymentMethod("online")}
                    >
                      <span className="org-pos__pay-icons" aria-hidden>
                        <QrCode className="h-4 w-4" />
                      </span>
                      スマホ払い
                    </button>
                  </div>
                </fieldset>

                {paymentMethod === "cash" && payYen > 0 && (
                  <div className="org-pos__cash-block">
                    <div className="org-pos__quick-cash" role="group" aria-label="お預かり金額">
                      <button
                        type="button"
                        className={cn("org-pos__quick-cash-btn", !cashEntered && "is-active")}
                        onClick={() => setCashReceived("")}
                      >
                        ちょうど
                      </button>
                      {quickCash.map((amount) => (
                        <button
                          key={amount}
                          type="button"
                          className={cn(
                            "org-pos__quick-cash-btn",
                            cashEntered && cashReceivedNum === amount && "is-active"
                          )}
                          onClick={() => setCashReceived(String(amount))}
                        >
                          {formatYen(amount)}
                        </button>
                      ))}
                    </div>
                    <div className="org-pos__cash">
                      <label>
                        お預かり
                        <input
                          inputMode="numeric"
                          value={cashReceived}
                          onChange={(e) => setCashReceived(e.target.value.replace(/[^\d]/g, ""))}
                          placeholder={`${payYen}（ちょうど）`}
                        />
                      </label>
                      <div className={cn("org-pos__change", cashShortYen > 0 && "is-short")}>
                        <span>{cashShortYen > 0 ? "不足" : "おつり"}</span>
                        <strong>{formatYen(cashShortYen > 0 ? cashShortYen : changeYen)}</strong>
                      </div>
                    </div>
                  </div>
                )}

                {paymentMethod === "online" && stripeReady && (
                  <p className="org-pos__online-hint">
                    お客様のスマホでQRを読み、Apple Pay または Google Pay で支払ってもらいます。カード番号の手入力は不要です。手数料（Stripe の決済手数料 3.6%、FREE プランはさらに 1%）を引いて、売上はだいたい週1回、登録口座へ振り込まれます。
                  </p>
                )}

                {paymentMethod === "tap" && (
                  <div className="org-pos__tap-help">
                    <p className="org-pos__tap-help-title">お客様のカードやスマホを、このiPhoneにかざしてもらう決済です</p>
                    <p>
                      {posTapConfigured
                        ? "「会計する」を押すと読み取りの画面が出ます。iPhone の上のほうに、カード・Apple Pay などをかざしてもらってください。使えるのは Visa・Mastercard・JCB・American Express です（Suica・iD・QUICPay は使えません）。"
                        : "iPhone のタッチ決済の店舗設定がまだです。いまはスマホ払いを使ってください。"}
                    </p>
                    <button type="button" className="org-pos__tap-howto-btn" onClick={() => void openTapHowTo()}>
                      <Nfc className="h-4 w-4" aria-hidden />
                      かざし方を見る
                    </button>
                    {stripeReady ? (
                      <button
                        type="button"
                        className="org-pos__setup-btn"
                        onClick={() => setPaymentMethod("online")}
                      >
                        スマホ払いに切り替える
                      </button>
                    ) : (
                      <p>
                        スマホ払いにも、売上受取設定が必要です。
                      </p>
                    )}
                  </div>
                )}

                {paymentMethod === "online" && !stripeReady && (
                  <div className="org-pos__stripe-help">
                    <p>
                      {stripeSubmitted
                        ? "審査が終わるまで、現金で会計できます。"
                        : "受取設定が必要です。売上受取設定から口座と本人確認を済ませてください。"}
                    </p>
                    {stripeConfigured && (
                      <div className="org-pos__setup-actions">
                        <Link href={PAYOUTS_HREF} className="org-pos__setup-btn">
                          {stripeSubmitted ? "設定を確認" : "受取設定をはじめる"}
                        </Link>
                      </div>
                    )}
                  </div>
                )}

                {pointsUsed > 0 && !pointsBlockNonCash && (
                  <p className="org-pos__points-sum">
                    {payYen > 0
                      ? `${paymentMethod === "cash" ? "現金" : paymentMethod === "tap" ? "iPhone のタッチ決済" : "スマホ払い"} ${formatYen(payYen)} ・ `
                      : "お支払いなし ・ "}
                    ポイント {pointsUsed}pt
                    {discountPlan && discountPlan.discountYen > 0 ? `（−${formatYen(discountPlan.discountYen)}）` : ""}
                  </p>
                )}
                <button
                  type="button"
                  className="org-pos__checkout"
                  disabled={
                    checkingOut ||
                    pointsBlockNonCash ||
                    (paymentMethod === "cash" && cashReceivedNum < payYen) ||
                    ((paymentMethod === "online" || paymentMethod === "tap") && !stripeReady) ||
                    (paymentMethod === "tap" && !posTapConfigured)
                  }
                  onClick={() => void handleCheckout()}
                >
                  {checkingOut
                    ? "処理中…"
                    : pointsBlockNonCash
                      ? "ポイントだけで払うときは現金を選んでください"
                      : paymentMethod === "cash"
                      ? pointsUsed > 0
                        ? payYen > 0
                          ? `${formatYen(payYen)}を会計する（${pointsUsed}pt 使う）`
                          : discountPlan
                            ? `${pointsUsed}ptで支払う`
                            : `${pointsUsed}ptで交換する`
                        : `${formatYen(subtotal)}を会計する`
                      : paymentMethod === "tap"
                        ? !stripeReady
                          ? "受取設定が必要です"
                          : !posTapConfigured
                            ? "店舗設定が必要です"
                            : /* Apple の指定（2026-12-18 の許可のメール）：最後の会計ボタンは「iPhoneのタッチ決済」そのまま。金額は上の合計に出ている */
                              "iPhoneのタッチ決済"
                        : stripeReady
                          ? `${formatYen(payYen)}のQRを出す${pointsUsed > 0 ? `（${pointsUsed}pt 使う）` : ""}`
                          : "受取設定が必要です"}
                </button>
              </div>
            </>
          )}
        </aside>
        )}
      </div>

      {hasCart && !cartInView && (
        <button type="button" className="org-pos__float-bar" onClick={scrollToCart}>
          <span className="org-pos__float-count">{itemCount}点</span>
          <span className="org-pos__float-total">{formatYen(payYen)}</span>
          <span className="org-pos__float-cta">
            会計へ
            <ChevronDown className="h-4 w-4" aria-hidden />
          </span>
        </button>
      )}

      {eventId ? (
        <PosPointsScanModal
          open={pointsScanOpen}
          onClose={() => setPointsScanOpen(false)}
          eventId={eventId}
          onResolved={(holder) => {
            setPointsHolder(holder);
            setPointsScanOpen(false);
            setCashReceived("");
          }}
        />
      ) : null}

      {productModal !== "closed" && productModalHostReady
        ? createPortal(
            <div className="org-pos__modal-backdrop" role="presentation">
          <div
            className="org-pos__modal"
            role="dialog"
            aria-modal
            aria-labelledby="pos-product-modal-title"
          >
            <div className="org-pos__modal-head">
              <h2 id="pos-product-modal-title">
                {productModal === "edit" ? "商品を編集" : "商品を追加"}
              </h2>
              <button
                type="button"
                className="org-pos__icon-btn"
                onClick={() => setProductModal("closed")}
                aria-label="閉じる"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              id="pos-product-form"
              className="org-pos__modal-body"
              onSubmit={(e) => {
                e.preventDefault();
                void saveProduct();
              }}
            >
              <p className="org-pos__modal-lead">
                登録した商品は、どのイベントでも使い回せます。
              </p>
              <label className="org-pos__field">
                商品名
                <input
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="例）揚げパン プレーン"
                  autoFocus
                />
              </label>
              <label className="org-pos__field">
                価格（円）
                <input
                  inputMode="numeric"
                  value={form.priceYen}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, priceYen: e.target.value.replace(/[^\d]/g, "") }))
                  }
                  placeholder="300"
                />
              </label>
              <label className="org-pos__field">
                カテゴリ
                <select
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value as PosCategoryId }))
                  }
                >
                  {POS_CATEGORIES.filter((c) => c.id !== "all").map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="org-pos__field">
                <span>商品画像</span>
                <div className="org-pos__image-row">
                  {form.imageUrl ? (
                    <Image
                      src={form.imageUrl}
                      alt=""
                      width={72}
                      height={72}
                      className="org-pos__image-preview"
                      unoptimized
                    />
                  ) : (
                    <div className="org-pos__image-preview is-empty">なし</div>
                  )}
                  <label className="org-pos__file-btn">
                    {uploading ? "アップロード中…" : "画像を選ぶ"}
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/gif,image/webp"
                      hidden
                      disabled={uploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void uploadImage(file);
                      }}
                    />
                  </label>
                </div>
              </div>
            </form>
            <div className="org-pos__modal-foot">
              <button
                type="button"
                className="org-pos__text-btn"
                onClick={() => setProductModal("closed")}
              >
                キャンセル
              </button>
              <button
                type="submit"
                form="pos-product-form"
                className="org-pos__checkout"
                disabled={savingProduct}
              >
                {savingProduct ? "保存中…" : "保存する"}
              </button>
            </div>
          </div>
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

/** 支払い待ちの画面に出す、預かっているポイントの説明（画面案 ⑧） */
function PendingPointsNote({ payYen, points }: { payYen: number; points: PendingPoints | null }) {
  if (!points) return null;
  return (
    <div className="org-pos__pending-points">
      <p className="org-pos__pending-points-pay">
        お支払い <strong>{formatYen(payYen)}</strong>
        {points.discountYen > 0 ? (
          <span>
            ポイント −{formatYen(points.discountYen)}（{points.pointsUsed}pt）
          </span>
        ) : null}
      </p>
      <p className="org-pos__pending-points-note">
        {points.name}さんの {points.pointsUsed}pt をお預かり中です。支払いが終わると使ったことになります。やめたとき・30分たっても払われないときは、自動で戻ります。
      </p>
    </div>
  );
}
