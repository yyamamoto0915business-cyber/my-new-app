import type { SupabaseClient } from "@supabase/supabase-js";
import {
  calcPosOrganizerNetYen,
  calcPosPlatformFeeYen,
} from "@/lib/pos/fee";
import type {
  PosCategoryId,
  PosPaymentMethod,
  PosProduct,
  PosSale,
  PosSaleItem,
  PosSalesSummary,
} from "@/lib/pos/types";

import { jstMonthKey, jstMonthRange, jstStartOfTodayIso, shiftMonth } from "@/lib/pos/jst";

type DbClient = SupabaseClient;

type ProductRow = {
  id: string;
  organizer_id: string;
  event_id: string | null;
  name: string;
  price_yen: number;
  category: string;
  image_url: string | null;
  /** 00127 の適用前は無い */
  point_price?: number | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type SaleRow = {
  id: string;
  organizer_id: string;
  event_id: string | null;
  payment_method: string;
  status: string;
  total_yen: number;
  cash_received_yen: number | null;
  cash_change_yen: number | null;
  platform_fee_yen: number;
  organizer_net_yen: number;
  stripe_checkout_session_id: string | null;
  stripe_payment_intent_id: string | null;
  paid_at: string | null;
  created_at: string;
  /** 00127 の適用前は無い */
  points_used?: number | null;
  points_user_id?: string | null;
  /** 00129 の適用前は無い */
  points_discount_yen?: number | null;
};

type SaleItemRow = {
  id: string;
  sale_id: string;
  product_id: string | null;
  product_name: string;
  unit_price_yen: number;
  quantity: number;
  line_total_yen: number;
  points_used?: number | null;
};

function mapProduct(row: ProductRow): PosProduct {
  return {
    id: row.id,
    organizerId: row.organizer_id,
    eventId: row.event_id,
    name: row.name,
    priceYen: row.price_yen,
    category: (row.category as PosCategoryId) || "other",
    imageUrl: row.image_url,
    pointPrice: row.point_price == null ? null : Number(row.point_price),
    sortOrder: row.sort_order,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSaleItem(row: SaleItemRow): PosSaleItem {
  return {
    id: row.id,
    saleId: row.sale_id,
    productId: row.product_id,
    productName: row.product_name,
    unitPriceYen: row.unit_price_yen,
    quantity: row.quantity,
    lineTotalYen: row.line_total_yen,
    pointsUsed: Number(row.points_used) || 0,
  };
}

function mapSale(row: SaleRow, items?: PosSaleItem[]): PosSale {
  return {
    id: row.id,
    organizerId: row.organizer_id,
    eventId: row.event_id,
    paymentMethod: row.payment_method as PosPaymentMethod,
    status: row.status as PosSale["status"],
    totalYen: row.total_yen,
    cashReceivedYen: row.cash_received_yen,
    cashChangeYen: row.cash_change_yen,
    platformFeeYen: row.platform_fee_yen,
    organizerNetYen: row.organizer_net_yen,
    stripeCheckoutSessionId: row.stripe_checkout_session_id,
    stripePaymentIntentId: row.stripe_payment_intent_id,
    paidAt: row.paid_at,
    createdAt: row.created_at,
    pointsUsed: Number(row.points_used) || 0,
    pointsUserId: row.points_user_id ?? null,
    pointsDiscountYen: Number(row.points_discount_yen) || 0,
    items,
  };
}

export async function listPosProducts(
  supabase: DbClient,
  organizerId: string,
  opts?: { eventId?: string | null; activeOnly?: boolean }
): Promise<PosProduct[]> {
  let q = supabase
    .from("pos_products")
    .select("*")
    .eq("organizer_id", organizerId)
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });

  if (opts?.activeOnly !== false) {
    q = q.eq("is_active", true);
  }

  const { data, error } = await q;
  if (error) throw error;

  // 商品は主催者の共通カタログ。eventId は売上記録用で、一覧では使わない。
  return ((data ?? []) as ProductRow[]).map(mapProduct);
}

export type PosProductInput = {
  name: string;
  priceYen: number;
  category: PosCategoryId;
  imageUrl?: string | null;
  eventId?: string | null;
  sortOrder?: number;
  isActive?: boolean;
};

export async function createPosProduct(
  supabase: DbClient,
  organizerId: string,
  input: PosProductInput
): Promise<PosProduct> {
  const { data, error } = await supabase
    .from("pos_products")
    .insert({
      organizer_id: organizerId,
      event_id: null,
      name: input.name.trim(),
      price_yen: Math.max(0, Math.round(input.priceYen)),
      category: input.category,
      image_url: input.imageUrl ?? null,
      sort_order: input.sortOrder ?? 0,
      is_active: input.isActive ?? true,
    })
    .select("*")
    .single();

  if (error) throw error;
  return mapProduct(data as ProductRow);
}

export async function updatePosProduct(
  supabase: DbClient,
  organizerId: string,
  productId: string,
  input: Partial<PosProductInput>
): Promise<PosProduct | null> {
  const patch: Record<string, unknown> = {};
  if (input.name != null) patch.name = input.name.trim();
  if (input.priceYen != null) patch.price_yen = Math.max(0, Math.round(input.priceYen));
  if (input.category != null) patch.category = input.category;
  if (input.imageUrl !== undefined) patch.image_url = input.imageUrl;
  if (input.sortOrder != null) patch.sort_order = input.sortOrder;
  if (input.isActive != null) patch.is_active = input.isActive;

  const { data, error } = await supabase
    .from("pos_products")
    .update(patch)
    .eq("id", productId)
    .eq("organizer_id", organizerId)
    .select("*")
    .maybeSingle();

  if (error) throw error;
  return data ? mapProduct(data as ProductRow) : null;
}

export async function deletePosProduct(
  supabase: DbClient,
  organizerId: string,
  productId: string
): Promise<boolean> {
  const { data, error } = await supabase
    .from("pos_products")
    .update({ is_active: false })
    .eq("id", productId)
    .eq("organizer_id", organizerId)
    .select("id")
    .maybeSingle();

  if (error) throw error;
  return !!data;
}

export type CheckoutLineInput = {
  productId: string;
  quantity: number;
};

/**
 * 会計でイベントポイントを使った分。使った本人の ID も残す。
 * 交換：byProduct（商品ID → 個数とpt）／割引：discount（使ったptと引いた円。会計全体から引く）
 */
export type SalePointsInput = {
  userId: string;
  byProduct?: Map<string, { units: number; points: number }>;
  discount?: { points: number; yen: number };
};

type SaleItemInsert = {
  product_id: string;
  product_name: string;
  unit_price_yen: number;
  quantity: number;
  line_total_yen: number;
  points_used?: number;
};

/** カートから、会計の行と合計を作る（現金・オンラインで同じ）。交換した分は ¥0、割引は合計から引く */
function buildSaleRows(
  byId: Map<string, PosProduct>,
  lines: CheckoutLineInput[],
  points?: SalePointsInput
): { items: SaleItemInsert[]; totalYen: number; pointsUsed: number; discountYen: number; listYen: number } {
  const items: SaleItemInsert[] = [];
  let totalYen = 0;
  let listYen = 0;
  let pointsUsed = 0;
  for (const line of lines) {
    const product = byId.get(line.productId);
    if (!product || line.quantity <= 0) {
      throw new Error("invalid_line");
    }
    const qty = Math.floor(line.quantity);
    const exchanged = points?.byProduct?.get(product.id);
    const units = Math.min(qty, Math.max(0, exchanged?.units ?? 0));
    const lineTotal = product.priceYen * (qty - units);
    totalYen += lineTotal;
    listYen += product.priceYen * qty;
    pointsUsed += units > 0 ? (exchanged?.points ?? 0) : 0;
    items.push({
      product_id: product.id,
      product_name: product.name,
      unit_price_yen: product.priceYen,
      quantity: qty,
      line_total_yen: lineTotal,
      ...(points ? { points_used: units > 0 ? (exchanged?.points ?? 0) : 0 } : {}),
    });
  }

  // 割引：会計全体から引く（商品ごとの金額は定価のまま）
  const discount = points?.discount;
  let discountYen = 0;
  if (discount && discount.points > 0) {
    discountYen = Math.floor(discount.yen);
    if (discountYen <= 0 || discountYen > totalYen) throw new Error("invalid_discount");
    totalYen -= discountYen;
    pointsUsed += Math.floor(discount.points);
  }
  return { items, totalYen, pointsUsed, discountYen, listYen };
}

export async function createCashSale(
  supabase: DbClient,
  organizerId: string,
  opts: {
    eventId: string | null;
    lines: CheckoutLineInput[];
    cashReceivedYen: number;
    /** 会計のID（ポイントを先に使うとき、同じIDで記録するため） */
    saleId?: string;
    points?: SalePointsInput;
  }
): Promise<PosSale> {
  const products = await listPosProducts(supabase, organizerId, {
    eventId: opts.eventId,
    activeOnly: true,
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  const { items, totalYen, pointsUsed, discountYen } = buildSaleRows(byId, opts.lines, opts.points);

  // ポイントだけで払う会計（¥0）は、ポイントを使ったときだけ認める
  if (items.length === 0 || (totalYen <= 0 && pointsUsed <= 0)) {
    throw new Error("empty_cart");
  }

  const cashReceived = Math.max(0, Math.round(opts.cashReceivedYen));
  if (cashReceived < totalYen) {
    throw new Error("insufficient_cash");
  }
  const change = cashReceived - totalYen;
  const now = new Date().toISOString();

  const { data: sale, error: saleErr } = await supabase
    .from("pos_sales")
    .insert({
      ...(opts.saleId ? { id: opts.saleId } : {}),
      organizer_id: organizerId,
      event_id: opts.eventId,
      payment_method: "cash",
      status: "paid",
      ...(pointsUsed > 0 && opts.points
        ? { points_used: pointsUsed, points_user_id: opts.points.userId }
        : {}),
      ...(discountYen > 0 ? { points_discount_yen: discountYen } : {}),
      total_yen: totalYen,
      cash_received_yen: cashReceived,
      cash_change_yen: change,
      platform_fee_yen: 0,
      organizer_net_yen: totalYen,
      paid_at: now,
    })
    .select("*")
    .single();

  if (saleErr) throw saleErr;

  const saleId = (sale as SaleRow).id;
  const { data: itemRows, error: itemErr } = await supabase
    .from("pos_sale_items")
    .insert(items.map((it) => ({ ...it, sale_id: saleId })))
    .select("*");

  if (itemErr) throw itemErr;

  return mapSale(
    sale as SaleRow,
    ((itemRows ?? []) as SaleItemRow[]).map(mapSaleItem)
  );
}

export async function createPendingOnlineSale(
  supabase: DbClient,
  organizerId: string,
  opts: {
    eventId: string | null;
    lines: CheckoutLineInput[];
    paymentMethod?: "online" | "tap";
    /** 会計のID（ポイントを先に預かるとき、同じIDで記録するため） */
    saleId?: string;
    /** イベントポイントを使う分（支払いが終わるまでは「預かり」。やめたら戻す） */
    points?: SalePointsInput;
    /** 手数料の率（千分率。プランで変わる。lib/pos/fee.ts の posFeePermilleForTier） */
    feePermille: number;
  }
): Promise<{ sale: PosSale; platformFeeYen: number; listYen: number }> {
  const products = await listPosProducts(supabase, organizerId, {
    eventId: opts.eventId,
    activeOnly: true,
  });
  const byId = new Map(products.map((p) => [p.id, p]));
  const { items, totalYen, pointsUsed, discountYen, listYen } = buildSaleRows(byId, opts.lines, opts.points);

  // オンラインは、払うお金があるときだけ（ポイントだけで払うときは現金の ¥0 会計にする）
  if (items.length === 0 || totalYen <= 0) {
    throw new Error("empty_cart");
  }

  // 手数料は、実際に払われる金額（ポイントを引いたあと）にかける
  const platformFeeYen = calcPosPlatformFeeYen(totalYen, opts.feePermille);
  const organizerNetYen = calcPosOrganizerNetYen(totalYen, platformFeeYen);

  const { data: sale, error: saleErr } = await supabase
    .from("pos_sales")
    .insert({
      ...(opts.saleId ? { id: opts.saleId } : {}),
      organizer_id: organizerId,
      event_id: opts.eventId,
      payment_method: opts.paymentMethod === "tap" ? "tap" : "online",
      status: "pending",
      ...(pointsUsed > 0 && opts.points
        ? { points_used: pointsUsed, points_user_id: opts.points.userId }
        : {}),
      ...(discountYen > 0 ? { points_discount_yen: discountYen } : {}),
      total_yen: totalYen,
      platform_fee_yen: platformFeeYen,
      organizer_net_yen: organizerNetYen,
    })
    .select("*")
    .single();

  if (saleErr) throw saleErr;

  const saleId = (sale as SaleRow).id;
  const { data: itemRows, error: itemErr } = await supabase
    .from("pos_sale_items")
    .insert(items.map((it) => ({ ...it, sale_id: saleId })))
    .select("*");

  if (itemErr) throw itemErr;

  return {
    sale: mapSale(
      sale as SaleRow,
      ((itemRows ?? []) as SaleItemRow[]).map(mapSaleItem)
    ),
    platformFeeYen,
    listYen,
  };
}

export async function attachStripeSessionToSale(
  supabase: DbClient,
  saleId: string,
  organizerId: string,
  sessionId: string
): Promise<void> {
  const { error } = await supabase
    .from("pos_sales")
    .update({ stripe_checkout_session_id: sessionId })
    .eq("id", saleId)
    .eq("organizer_id", organizerId);
  if (error) throw error;
}

export async function attachStripePaymentIntentToSale(
  supabase: DbClient,
  saleId: string,
  organizerId: string,
  paymentIntentId: string
): Promise<void> {
  const { error } = await supabase
    .from("pos_sales")
    .update({ stripe_payment_intent_id: paymentIntentId })
    .eq("id", saleId)
    .eq("organizer_id", organizerId);
  if (error) throw error;
}

export async function markPosSalePaidBySession(
  supabase: DbClient,
  sessionId: string,
  paymentIntentId: string | null,
  amountYen: number
): Promise<void> {
  const { data: sale } = await supabase
    .from("pos_sales")
    .select("*")
    .eq("stripe_checkout_session_id", sessionId)
    .maybeSingle();

  if (!sale) return;
  if ((sale as SaleRow).status === "paid") return;

  const fee = (sale as SaleRow).platform_fee_yen ?? calcPosPlatformFeeYen(amountYen);
  const net = calcPosOrganizerNetYen(amountYen, fee);
  const now = new Date().toISOString();

  await supabase
    .from("pos_sales")
    .update({
      status: "paid",
      total_yen: amountYen,
      platform_fee_yen: fee,
      organizer_net_yen: net,
      stripe_payment_intent_id: paymentIntentId,
      paid_at: now,
    })
    .eq("id", (sale as SaleRow).id);
}

/** Stripe Webhook 用: Terminal タッチ決済の完了 */
export async function markPosSalePaidByPaymentIntent(
  supabase: DbClient,
  paymentIntentId: string,
  amountYen: number
): Promise<void> {
  if (!paymentIntentId) return;
  const { data: sale } = await supabase
    .from("pos_sales")
    .select("*")
    .eq("stripe_payment_intent_id", paymentIntentId)
    .maybeSingle();

  if (!sale) return;
  if ((sale as SaleRow).status === "paid") return;

  const fee = (sale as SaleRow).platform_fee_yen ?? calcPosPlatformFeeYen(amountYen);
  const net = calcPosOrganizerNetYen(amountYen, fee);
  const now = new Date().toISOString();

  await supabase
    .from("pos_sales")
    .update({
      status: "paid",
      total_yen: amountYen,
      platform_fee_yen: fee,
      organizer_net_yen: net,
      paid_at: now,
    })
    .eq("id", (sale as SaleRow).id);
}

/** 会計を返金済みにする（現金取消／Stripe返金後） */
export async function markPosSaleRefunded(
  supabase: DbClient,
  organizerId: string,
  saleId: string
): Promise<PosSale | null> {
  const sale = await getPosSaleById(supabase, organizerId, saleId);
  if (!sale) return null;
  if (sale.status === "refunded") return sale;
  if (sale.status !== "paid") {
    throw new Error("not_refundable");
  }

  const { data, error } = await supabase
    .from("pos_sales")
    .update({ status: "refunded" })
    .eq("id", saleId)
    .eq("organizer_id", organizerId)
    .eq("status", "paid")
    .select("*")
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;

  return mapSale(data as SaleRow, sale.items);
}

/** Stripe Webhook 用: payment_intent から POS 売上を返金済みにする */
export async function markPosSaleRefundedByPaymentIntent(
  supabase: DbClient,
  paymentIntentId: string
): Promise<void> {
  if (!paymentIntentId) return;
  await supabase
    .from("pos_sales")
    .update({ status: "refunded" })
    .eq("stripe_payment_intent_id", paymentIntentId)
    .eq("status", "paid");
}

/** Stripe の決済（Checkout セッション or PaymentIntent）から POS の会計を探す（Webhook・取り消し用） */
export async function getPosSaleByStripeRef(
  supabase: DbClient,
  ref: { sessionId?: string | null; paymentIntentId?: string | null }
): Promise<PosSale | null> {
  let q = supabase.from("pos_sales").select("*");
  if (ref.sessionId) q = q.eq("stripe_checkout_session_id", ref.sessionId);
  else if (ref.paymentIntentId) q = q.eq("stripe_payment_intent_id", ref.paymentIntentId);
  else return null;
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  return data ? mapSale(data as SaleRow) : null;
}

/** 支払い待ちの会計を「取り消し」にする。支払い待ちでなければ何もしない（取り消したら true） */
export async function markPosSaleCancelledIfPending(supabase: DbClient, saleId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("pos_sales")
    .update({ status: "cancelled" })
    .eq("id", saleId)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

/** ポイントを預かったまま、しばらく支払い待ちの会計（レジを開いたときに片づける） */
export async function listStalePendingPointSales(
  supabase: DbClient,
  organizerId: string,
  olderThanIso: string
): Promise<PosSale[]> {
  const { data, error } = await supabase
    .from("pos_sales")
    .select("*")
    .eq("organizer_id", organizerId)
    .eq("status", "pending")
    .gt("points_used", 0)
    .lt("created_at", olderThanIso)
    .limit(20);
  if (error) throw error;
  return ((data ?? []) as SaleRow[]).map((row) => mapSale(row));
}

export async function getPosSaleById(
  supabase: DbClient,
  organizerId: string,
  saleId: string
): Promise<PosSale | null> {
  const { data: sale, error } = await supabase
    .from("pos_sales")
    .select("*")
    .eq("id", saleId)
    .eq("organizer_id", organizerId)
    .maybeSingle();

  if (error) throw error;
  if (!sale) return null;

  const { data: items, error: itemErr } = await supabase
    .from("pos_sale_items")
    .select("*")
    .eq("sale_id", saleId);

  if (itemErr) throw itemErr;

  return mapSale(
    sale as SaleRow,
    ((items ?? []) as SaleItemRow[]).map(mapSaleItem)
  );
}

/** 日本時間の今日の始まり（サーバーの時計は日本時間ではないので、朝9時より前の売上が前の日に入っていた 2026-12-10） */
function startOfTodayIso(): string {
  return jstStartOfTodayIso();
}

export async function getPosSalesSummary(
  supabase: DbClient,
  organizerId: string,
  opts?: { eventId?: string | null; sinceIso?: string }
): Promise<{ summary: PosSalesSummary; sales: PosSale[] }> {
  const since = opts?.sinceIso ?? startOfTodayIso();

  let q = supabase
    .from("pos_sales")
    .select("*")
    .eq("organizer_id", organizerId)
    .in("status", ["paid", "refunded"])
    .gte("paid_at", since)
    .order("paid_at", { ascending: false })
    .limit(100);

  if (opts?.eventId) {
    q = q.eq("event_id", opts.eventId);
  }

  const { data: saleRows, error } = await q;
  if (error) throw error;

  const salesRaw = (saleRows ?? []) as SaleRow[];
  const saleIds = salesRaw.map((s) => s.id);

  let itemRows: SaleItemRow[] = [];
  if (saleIds.length > 0) {
    const { data: items, error: itemErr } = await supabase
      .from("pos_sale_items")
      .select("*")
      .in("sale_id", saleIds);
    if (itemErr) throw itemErr;
    itemRows = (items ?? []) as SaleItemRow[];
  }

  const itemsBySale = new Map<string, PosSaleItem[]>();
  for (const row of itemRows) {
    const list = itemsBySale.get(row.sale_id) ?? [];
    list.push(mapSaleItem(row));
    itemsBySale.set(row.sale_id, list);
  }

  const sales = salesRaw.map((s) => mapSale(s, itemsBySale.get(s.id)));
  return { summary: summarizePosSales(sales), sales };
}

/** 会計の一覧から、合計・支払い方法ごと・商品ごとをまとめる（返金したものは数えない） */
export function summarizePosSales(sales: PosSale[]): PosSalesSummary {
  const paidSales = sales.filter((s) => s.status === "paid");

  let totalYen = 0;
  let cashYen = 0;
  let onlineYen = 0;
  let platformFeeYen = 0;
  let pointsDiscountYen = 0;
  const productMap = new Map<
    string,
    { productId: string | null; productName: string; quantity: number; totalYen: number }
  >();

  for (const sale of paidSales) {
    totalYen += sale.totalYen;
    platformFeeYen += sale.platformFeeYen;
    pointsDiscountYen += sale.pointsDiscountYen;
    if (sale.paymentMethod === "cash") cashYen += sale.totalYen;
    else onlineYen += sale.totalYen;

    for (const item of sale.items ?? []) {
      const key = item.productId ?? item.productName;
      const prev = productMap.get(key) ?? {
        productId: item.productId,
        productName: item.productName,
        quantity: 0,
        totalYen: 0,
      };
      prev.quantity += item.quantity;
      prev.totalYen += item.lineTotalYen;
      productMap.set(key, prev);
    }
  }

  return {
    totalYen,
    cashYen,
    onlineYen,
    saleCount: paidSales.length,
    platformFeeYen,
    pointsDiscountYen,
    byProduct: Array.from(productMap.values()).sort((a, b) => b.quantity - a.quantity),
  };
}

const PAGE = 1000;

/** 期間（from 以上 to 未満）の会計を全部（商品つき）。これまでの売上・CSV 用 */
export async function listPosSalesInRange(
  supabase: DbClient,
  organizerId: string,
  opts: { fromIso: string; toIso: string; eventId?: string | null }
): Promise<PosSale[]> {
  const rows: SaleRow[] = [];
  for (let page = 0; page < 20; page++) {
    let q = supabase
      .from("pos_sales")
      .select("*")
      .eq("organizer_id", organizerId)
      .in("status", ["paid", "refunded"])
      .gte("paid_at", opts.fromIso)
      .lt("paid_at", opts.toIso)
      .order("paid_at", { ascending: false })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (opts.eventId) q = q.eq("event_id", opts.eventId);
    const { data, error } = await q;
    if (error) throw error;
    const got = (data ?? []) as SaleRow[];
    rows.push(...got);
    if (got.length < PAGE) break;
  }

  const itemRows: SaleItemRow[] = [];
  const ids = rows.map((r) => r.id);
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from("pos_sale_items").select("*").in("sale_id", ids.slice(i, i + 200));
    if (error) throw error;
    itemRows.push(...((data ?? []) as SaleItemRow[]));
  }
  const itemsBySale = new Map<string, PosSaleItem[]>();
  for (const row of itemRows) {
    const list = itemsBySale.get(row.sale_id) ?? [];
    list.push(mapSaleItem(row));
    itemsBySale.set(row.sale_id, list);
  }
  return rows.map((r) => mapSale(r, itemsBySale.get(r.id)));
}

/** 月ごとの売上の合計（日本時間、返金したものは数えない）。古い月から順に、売上のない月も 0 で入れる */
export async function getPosMonthlyTotals(
  supabase: DbClient,
  organizerId: string,
  opts: { fromMonth: string; toMonth: string; eventId?: string | null }
): Promise<Array<{ month: string; totalYen: number; saleCount: number }>> {
  const { fromIso } = jstMonthRange(opts.fromMonth);
  const { toIso } = jstMonthRange(opts.toMonth);
  const totals = new Map<string, { totalYen: number; saleCount: number }>();
  for (let m = opts.fromMonth; m <= opts.toMonth; m = shiftMonth(m, 1)) totals.set(m, { totalYen: 0, saleCount: 0 });
  for (let page = 0; page < 50; page++) {
    let q = supabase
      .from("pos_sales")
      .select("paid_at, total_yen")
      .eq("organizer_id", organizerId)
      .eq("status", "paid")
      .gte("paid_at", fromIso)
      .lt("paid_at", toIso)
      .order("paid_at", { ascending: true })
      .range(page * PAGE, page * PAGE + PAGE - 1);
    if (opts.eventId) q = q.eq("event_id", opts.eventId);
    const { data, error } = await q;
    if (error) throw error;
    const got = (data ?? []) as Array<{ paid_at: string | null; total_yen: number }>;
    for (const r of got) {
      if (!r.paid_at) continue;
      const t = totals.get(jstMonthKey(r.paid_at));
      if (t) {
        t.totalYen += r.total_yen;
        t.saleCount += 1;
      }
    }
    if (got.length < PAGE) break;
  }
  return Array.from(totals.entries()).map(([month, t]) => ({ month, ...t }));
}

/** 使っている（消していない）商品の数 */
export async function countActivePosProducts(supabase: DbClient, organizerId: string): Promise<number> {
  const { count, error } = await supabase
    .from("pos_products")
    .select("id", { count: "exact", head: true })
    .eq("organizer_id", organizerId)
    .eq("is_active", true);
  if (error) throw error;
  return count ?? 0;
}
