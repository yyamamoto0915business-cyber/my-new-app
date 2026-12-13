/** お店のクーポン：画面とサーバーで共有する定数と型（ブラウザでも読める） */

export const COUPON_TITLE_MAX = 40;
export const COUPON_DETAIL_MAX = 200;
export const COUPON_CONDITIONS_MAX = 120;

export type CouponRedeemMode = "self" | "staff";
export type CouponStatus = "public" | "hidden";

export type StoreCoupon = {
  id: string;
  storeId: string;
  title: string;
  detail: string | null;
  conditions: string | null;
  /** YYYY-MM-DD（JST） */
  startsOn: string | null;
  endsOn: string | null;
  totalLimit: number | null;
  redeemMode: CouponRedeemMode;
  status: CouponStatus;
  sortOrder: number;
  createdAt: string;
};

/** お店の管理画面に出す数 */
export type StoreCouponWithStats = StoreCoupon & { claimed: number; used: number };

/** お客さんに見せるクーポン（残り枚数つき） */
export type PublicStoreCoupon = Omit<StoreCoupon, "status" | "sortOrder" | "createdAt" | "storeId"> & {
  /** 先着のとき、残りの枚数。制限なしは null */
  remaining: number | null;
};

export type CouponClaim = {
  id: string;
  couponId: string;
  code: string;
  nickname: string;
  claimedAt: string;
  usedAt: string | null;
  usedBy: CouponRedeemMode | null;
};


/** マイページの「クーポン」：受け取ったクーポン1枚ぶん */
export type MyCouponState = "usable" | "notYet" | "used" | "expired" | "stopped";
export type MyCouponItem = {
  claim: CouponClaim;
  coupon: PublicStoreCoupon;
  store: { id: string; name: string; kind: string; coverImageUrl: string | null; href: string };
  state: MyCouponState;
};

/** ホームの「クーポンがあるお店」：1枚ぶん（お店の情報つき） */
export type FeaturedCoupon = {
  id: string;
  title: string;
  startsOn: string | null;
  endsOn: string | null;
  remaining: number | null;
  store: { id: string; name: string; kind: string; coverImageUrl: string | null; href: string; areaLabel: string | null };
};
