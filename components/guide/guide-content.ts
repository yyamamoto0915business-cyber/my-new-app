import type { LucideIcon } from "lucide-react";
import {
  Bookmark,
  ClipboardList,
  Coins,
  CreditCard,
  Gamepad2,
  HandHeart,
  MessageCircle,
  Ticket,
  Truck,
  Users,
  Wallet,
} from "lucide-react";

export type GuideTabId = "join" | "host" | "store";

export const GUIDE_TABS: { id: GuideTabId; label: string; shortLabel: string }[] = [
  { id: "join", label: "参加する・遊ぶ", shortLabel: "参加する" },
  { id: "host", label: "イベントを主催する", shortLabel: "主催する" },
  { id: "store", label: "お店・キッチンカー", shortLabel: "お店" },
];

export function parseGuideTab(value: string | string[] | undefined): GuideTabId {
  const v = Array.isArray(value) ? value[0] : value;
  return v === "host" || v === "store" ? v : "join";
}

/** image：その手順の本物の画面（見本データ。public/guide/） */
/** imageFocus：画面のどの高さを見せるか（object-position。既定は上） */
export type GuideStep = { title: string; text: string; image?: string; imageFocus?: string; href?: string };

export type GuideFeature = {
  /** まとまりの見出し（同じ見出しのものを1つにまとめて出す） */
  group: string;
  Icon: LucideIcon;
  title: string;
  text: string;
  /** 使えるプラン（主催者・お店向けだけ） */
  plan?: string;
  href?: string;
  linkLabel?: string;
};

export type GuideFaq = { q: string; a: string };

export type GuideCta = { label: string; href: string };

export type GuideSection = {
  title: string;
  lead: string;
  ctas: [GuideCta, GuideCta];
  stepsTitle: string;
  steps: GuideStep[];
  featuresTitle: string;
  features: GuideFeature[];
  faqs: GuideFaq[];
};

export const GUIDE_SECTIONS: Record<GuideTabId, GuideSection> = {
  join: {
    title: "まちのイベントに、参加しよう",
    lead: "さがして、申し込んで、当日はスマホで受付。見るだけなら登録はいりません。",
    ctas: [
      { label: "イベントをさがす", href: "/events" },
      { label: "無料で登録する", href: "/auth?tab=signup" },
    ],
    stepsTitle: "参加の流れ",
    steps: [
      { title: "さがす", text: "地域やジャンルで、イベントやお店をさがす", image: "/guide/join-1.webp", href: "/events" },
      { title: "申し込む", text: "無料のアカウントで申し込み。参加費はカードなどで", image: "/guide/join-2.webp", imageFocus: "50% 38%" },
      { title: "受付", text: "届いた参加パスのQRを、会場で見せるだけ", image: "/guide/join-3.webp", imageFocus: "50% 58%", href: "/pass" },
      { title: "遊ぶ", text: "会場のQRでゲーム。クリアでポイントや特典", image: "/guide/join-4.webp", href: "/?kind=game" },
    ],
    featuresTitle: "できること",
    features: [
      {
        group: "さがす・申し込む",
        Icon: Bookmark,
        title: "保存",
        text: "気になるイベントやお店を保存して、あとで見返せます。",
        href: "/saved",
        linkLabel: "開く",
      },
      {
        group: "会場で楽しむ",
        Icon: Coins,
        title: "イベントポイント",
        text: "ゲームのクリアでもらえて、開催中に交換や割引に使えます。",
        href: "/points",
        linkLabel: "開く",
      },
      {
        group: "会場で楽しむ",
        Icon: Ticket,
        title: "お店のクーポン",
        text: "お店のページで受け取り、お店で見せて使います。",
      },
      {
        group: "活動に関わる",
        Icon: HandHeart,
        title: "ボランティアに応募",
        text: "受付・誘導・設営など、役割をえらんで応募できます。",
        href: "/volunteer",
        linkLabel: "募集を見る",
      },
    ],
    faqs: [
      {
        q: "アカウント登録は必要ですか？",
        a: "見るだけなら必要ありません。参加の申し込み、ボランティアの応募、クーポンの受け取りには、無料のアカウントが必要です。",
      },
      {
        q: "お金はかかりますか？",
        a: "MachiGlyphは無料で使えます。参加費は、イベントごとに主催者が決めています。",
      },
      {
        q: "支払い方法は何が使えますか？",
        a: "クレジットカードなどで支払えます（Stripeによる安全な決済）。会場のレジでは、現金やスマホ払いが使えることもあります。",
      },
      {
        q: "申し込みのキャンセルはできますか？",
        a: "イベントごとの決まりにしたがいます。それぞれのイベントのページで、キャンセルの条件をご確認ください。",
      },
      {
        q: "イベントポイントはいつまで使えますか？",
        a: "もらったイベントの開催中だけ、そのイベントで使えます。ほかのイベントでは使えません。",
      },
      {
        q: "「クーポン」と「クリア特典」はちがうものですか？",
        a: "クーポンは、お店やキッチンカーがふだんの営業で配るものです。クリア特典は、イベントのゲームをクリアするともらえるもので、会場で引き換えます。",
      },
    ],
  },

  host: {
    title: "イベントを、ひらこう",
    lead: "掲載から当日の受付・レジ・ゲームまで、ひとつの管理画面で。スマホだけでも運営できます。",
    ctas: [
      { label: "主催者として登録する", href: "/organizer/register" },
      { label: "ログインする", href: "/auth?next=%2Forganizer" },
    ],
    stepsTitle: "主催の流れ",
    steps: [
      { title: "登録", text: "無料で主催者登録。表示する名前を入れるだけ", image: "/guide/host-1.webp", imageFocus: "50% 40%" },
      { title: "掲載", text: "イベントや募集を作る。下書き保存もできる", image: "/guide/host-2.webp", imageFocus: "50% 45%" },
      { title: "当日", text: "QRで受付。レジや景品の引き換えも同じ画面で", image: "/guide/host-3.webp" },
      { title: "ふりかえり", text: "参加した人の数や売上を、グラフで見る", image: "/guide/host-4.webp", imageFocus: "50% 48%" },
    ],
    featuresTitle: "できること",
    features: [
      {
        group: "掲載・申し込み",
        Icon: ClipboardList,
        title: "申し込みの管理",
        text: "定員・参加費・質問を決めて受付。参加者の一覧も。",
        plan: "FREE〜",
      },
      {
        group: "掲載・申し込み",
        Icon: HandHeart,
        title: "ボランティア募集",
        text: "役割ごとに募集して、応募の確認までアプリで。",
        plan: "FREE〜",
      },
      {
        group: "当日の運営",
        Icon: CreditCard,
        title: "レジ・当日販売",
        text: "現金・スマホ払い・iPhoneのカードタッチに対応。",
        plan: "STANDARD〜",
      },
      {
        group: "盛り上げる",
        Icon: Gamepad2,
        title: "ゲーム",
        text: "スタンプラリーやクイズなど11種類。QRポスターも印刷できます。",
        plan: "GAME〜",
      },
      {
        group: "盛り上げる",
        Icon: Coins,
        title: "イベントポイント",
        text: "ゲームのクリアで配り、開催中に交換や割引に。",
        plan: "GAME〜",
      },
      {
        group: "連絡・チーム・お金",
        Icon: MessageCircle,
        title: "チャット・お知らせ",
        text: "参加者やスタッフに、まとめて連絡できます。",
        plan: "FREE〜",
      },
      {
        group: "連絡・チーム・お金",
        Icon: Users,
        title: "チームで運営",
        text: "5人まで招待して、役割を分けて運営できます。",
        plan: "TEAM",
      },
      {
        group: "連絡・チーム・お金",
        Icon: Wallet,
        title: "売上の受け取り",
        text: "Stripeの設定をすると、参加費やレジの売上を口座へ。",
      },
    ],
    faqs: [
      {
        q: "参加費を受け取るには？",
        a: "管理画面の「売上受取設定」で、Stripeとつなぐと受け取れます。プランとは別の設定です。",
      },
      {
        q: "プランはあとから変えられますか？",
        a: "はい。管理画面の「主催者プラン」から、いつでも変えられます。iPhoneアプリからも申し込めます。",
      },
      {
        q: "パソコンがなくても使えますか？",
        a: "はい。掲載の作成から当日の受付・レジまで、スマホだけで使えます。パソコンやタブレットでも、同じように使えます。",
      },
      {
        q: "ひとりで運営するのが大変です。",
        a: "TEAMプランなら、招待リンクでメンバーを追加して、当日の受付やレジを分担できます。",
      },
    ],
  },

  store: {
    title: "お店のことを、まちに届けよう",
    lead: "お店のページを作って、メニューやお知らせを自分で更新。クーポンも配れます。",
    ctas: [
      { label: "お店を掲載する", href: "/organizer/register" },
      { label: "掲載を相談する", href: "/contact" },
    ],
    stepsTitle: "はじめかた",
    steps: [
      { title: "ページを作る", text: "写真・メニュー・営業時間などを登録", image: "/guide/store-1.webp", imageFocus: "50% 34%" },
      { title: "お知らせ", text: "新メニューやお休みを、いつでも更新", image: "/guide/store-2.webp" },
      { title: "クーポン", text: "先着の数と期間を決めて配る", image: "/guide/store-3.webp" },
      { title: "イベント", text: "お店めぐりラリーのスポットにも。特典で来店のきっかけに", image: "/guide/store-4.webp", imageFocus: "50% 52%" },
    ],
    featuresTitle: "できること",
    features: [
      {
        group: "お店を伝える",
        Icon: Truck,
        title: "キッチンカーの出店情報",
        text: "出店の予定と場所で「今日どこにいるか」を伝えます。",
        plan: "FREE〜",
      },
      {
        group: "会計・相談",
        Icon: CreditCard,
        title: "レジ",
        text: "現金・スマホ払い・iPhoneのカードタッチで会計。",
        plan: "STANDARD〜",
      },
    ],
    faqs: [
      {
        q: "ページの内容は自分で変えられますか？",
        a: "はい。管理画面から、写真・メニュー・料金・営業時間・お知らせをいつでも変えられます。",
      },
      {
        q: "クーポンは何人に配れますか？",
        a: "先着の数と期間を、クーポンごとに決められます。1人が受け取れるのは1回です。受け取った人の数や使われた数も見られます。",
      },
      {
        q: "スタッフがいないお店でもクーポンを使えますか？",
        a: "はい。「お客さんが自分で使う」を選ぶと、お客さんが画面の「使う」を押して使います。スタッフがいるお店は「お店がコードを確かめる」も選べます。",
      },
    ],
  },
};
