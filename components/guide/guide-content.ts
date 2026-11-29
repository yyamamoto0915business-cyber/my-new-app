import type { LucideIcon } from "lucide-react";
import {
  Bookmark,
  CalendarDays,
  ClipboardList,
  Coins,
  CreditCard,
  Gamepad2,
  HandHeart,
  Megaphone,
  MessageCircle,
  QrCode,
  ScanLine,
  Search,
  Store,
  Ticket,
  Truck,
  UserPlus,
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

export type GuideStep = { title: string; text: string };

export type GuideFeature = {
  /** まとまりの見出し（同じ見出しのものを1つにまとめて出す） */
  group: string;
  Icon: LucideIcon;
  title: string;
  text: string;
  /** 使えるプラン（主催者向けだけ） */
  plan?: string;
  href?: string;
  linkLabel?: string;
};

export type GuideFaq = { q: string; a: string };

export type GuideCta = { label: string; href: string };

export type GuideSection = {
  kicker: string;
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
    kicker: "FOR PARTICIPANTS",
    title: "まちのイベントに、参加しよう",
    lead: "イベントやお店をさがして、申し込み、当日はスマホひとつで受付。ゲームで遊んで、ポイントや特典も。見るだけなら登録はいりません。",
    ctas: [
      { label: "イベントをさがす", href: "/events" },
      { label: "無料で登録する", href: "/auth?tab=signup" },
    ],
    stepsTitle: "参加するまでの流れ",
    steps: [
      {
        title: "さがす",
        text: "イベント・お店・キッチンカーを、地域やジャンルでさがせます。",
      },
      {
        title: "申し込む",
        text: "無料のアカウントで「参加する」。参加費のあるイベントは、その場でカードなどで支払えます。",
      },
      {
        title: "参加パスで受付",
        text: "申し込むと参加パスが届きます。会場ではパスのQRを見せるだけで受付が終わります。",
      },
      {
        title: "遊んで、もらう",
        text: "会場のQRを読むとゲームが始まります。クリアすると、ポイントやクリア特典がもらえます。",
      },
    ],
    featuresTitle: "できること",
    features: [
      {
        group: "さがす・申し込む",
        Icon: Search,
        title: "イベント・お店をさがす",
        text: "お祭り・マルシェ・講座から、まちのお店やキッチンカーの出店情報まで。",
        href: "/events",
        linkLabel: "さがす",
      },
      {
        group: "さがす・申し込む",
        Icon: QrCode,
        title: "参加パス",
        text: "申し込んだイベントのパスがまとまります。受付のQRもここから出せます。",
        href: "/pass",
        linkLabel: "参加パスを開く",
      },
      {
        group: "会場で楽しむ",
        Icon: Gamepad2,
        title: "ゲームで遊ぶ",
        text: "スタンプラリー・クイズ・謎解き街歩きなど。会場のQRを読むか、コードを入れて始めます。",
        href: "/play/code",
        linkLabel: "コードで始める",
      },
      {
        group: "会場で楽しむ",
        Icon: Coins,
        title: "イベントポイント",
        text: "ゲームをクリアするともらえます。そのイベントの開催中に、商品との交換や割引に使えます。",
        href: "/points",
        linkLabel: "ポイントを見る",
      },
      {
        group: "会場で楽しむ",
        Icon: Ticket,
        title: "お店のクーポン",
        text: "お店・キッチンカーのページで受け取って、お店で見せて使います。1人1回ずつです。",
      },
      {
        group: "活動に関わる",
        Icon: HandHeart,
        title: "ボランティアに応募",
        text: "受付・誘導・設営など、役割をえらんで応募。主催者とはチャットでやりとりできます。",
        href: "/volunteer",
        linkLabel: "募集を見る",
      },
      {
        group: "さがす・申し込む",
        Icon: Bookmark,
        title: "保存して、あとで見る",
        text: "気になるイベントやお店を保存しておけば、あとからすぐに見返せます。",
        href: "/saved",
        linkLabel: "保存したもの",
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
    kicker: "FOR ORGANIZERS",
    title: "イベントを、ひらこう",
    lead: "掲載から申し込みの受付、当日の受付・レジ・ゲームまで、ひとつの管理画面で。スマホだけでも運営できます。まずは無料のFREEプランから。",
    ctas: [
      { label: "主催者として登録する", href: "/organizer/register" },
      { label: "ログインして管理画面へ", href: "/auth?next=%2Forganizer" },
    ],
    stepsTitle: "主催するまでの流れ",
    steps: [
      {
        title: "主催者登録",
        text: "無料のアカウントを作り、団体名やお問い合わせ先を登録します。",
      },
      {
        title: "掲載する",
        text: "イベント・お店・キッチンカー・ボランティア募集を作ります。下書きで保存して、あとから仕上げられます。",
      },
      {
        title: "当日を回す",
        text: "参加パスのQRで受付。レジでの販売や、ゲームの景品の引き換えも「当日の受付」の画面からできます。",
      },
      {
        title: "ふりかえる",
        text: "参加した人の数やゲームの結果を見て、次のイベントに生かせます。",
      },
    ],
    featuresTitle: "主催者ができること",
    features: [
      {
        group: "掲載・申し込み",
        Icon: CalendarDays,
        title: "掲載の管理",
        text: "イベント・お店・キッチンカー・ボランティア募集を、まとめて作って管理できます。",
        plan: "FREE〜",
      },
      {
        group: "掲載・申し込み",
        Icon: ClipboardList,
        title: "申し込み・参加者の管理",
        text: "定員や参加費、申し込み時の質問を決めて受付。参加者の一覧もすぐに見られます。",
        plan: "FREE〜",
      },
      {
        group: "当日の運営",
        Icon: ScanLine,
        title: "当日の受付",
        text: "参加パスのQRを読むだけで受付。このイベントのゲームの様子や、景品の引き換えもここで。",
        plan: "FREE〜",
      },
      {
        group: "当日の運営",
        Icon: CreditCard,
        title: "レジ・当日販売",
        text: "現金・スマホ払い（Apple Pay / Google Pay）・iPhoneのカードタッチに対応。イベントポイントでの割引もできます。",
        plan: "STANDARD〜",
      },
      {
        group: "盛り上げる",
        Icon: Gamepad2,
        title: "ゲームをつくる",
        text: "スタンプラリーやクイズなど、参加型のゲームをかんたんに作れます。QRポスターも印刷できます。",
        plan: "GAME〜",
      },
      {
        group: "盛り上げる",
        Icon: Coins,
        title: "イベントポイント",
        text: "ゲームのクリアでポイントを配り、開催中に商品との交換や割引に使ってもらえます。",
        plan: "GAME〜",
      },
      {
        group: "掲載・申し込み",
        Icon: HandHeart,
        title: "ボランティア・スタッフ募集",
        text: "役割ごとに募集を作り、応募の確認から当日の連絡までアプリの中で完結します。",
        plan: "FREE〜",
      },
      {
        group: "連絡・チーム・お金",
        Icon: MessageCircle,
        title: "チャット・お知らせ",
        text: "参加者やスタッフに、まとめてお知らせを送ったり、1対1でやりとりしたりできます。",
        plan: "FREE〜",
      },
      {
        group: "連絡・チーム・お金",
        Icon: Users,
        title: "チームで運営",
        text: "5人までメンバーを招待して、管理者・編集者・スタッフに役割を分けられます。",
        plan: "TEAM",
      },
      {
        group: "連絡・チーム・お金",
        Icon: Wallet,
        title: "売上の受け取り",
        text: "参加費やレジの売上は、売上受取の設定（Stripe）をすると口座で受け取れます。",
      },
    ],
    faqs: [
      {
        q: "無料で主催できますか？",
        a: "はい。FREEプランなら、公開中の掲載1件まで無料です。たくさん掲載したいときは、STANDARDプラン（月額980円）から掲載数の制限がなくなります。",
      },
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
    kicker: "FOR SHOPS & KITCHEN CARS",
    title: "お店のことを、まちに届けよう",
    lead: "お店やキッチンカーのページを作って、メニューやお知らせを自分で更新。クーポンを配ったり、イベントの日にレジや受付を使ったりもできます。",
    ctas: [
      { label: "お店を掲載する", href: "/organizer/register" },
      { label: "掲載を相談する", href: "/contact" },
    ],
    stepsTitle: "はじめかた",
    steps: [
      {
        title: "ページを作る",
        text: "写真・メニュー・料金・営業時間・アクセスを登録します。FREEプランなら1件まで無料です。",
      },
      {
        title: "お知らせを出す",
        text: "新メニューやお休み、出店の予定を、いつでも自分で更新できます。",
      },
      {
        title: "クーポンを配る",
        text: "「はじめての方」「学生割引」など、先着の数や期間を決めて配れます。",
      },
      {
        title: "イベントにも参加",
        text: "お店でワークショップを開いたり、まちのゲームのスポットになったりできます。",
      },
    ],
    featuresTitle: "お店・キッチンカーができること",
    features: [
      {
        group: "お店を伝える",
        Icon: Store,
        title: "お店のページ",
        text: "写真・メニュー・料金表・アクセス・営業時間に、電話・道案内・Instagramへのボタンもつきます。",
        plan: "FREE〜",
      },
      {
        group: "お店を伝える",
        Icon: Truck,
        title: "キッチンカーの出店情報",
        text: "出店のスケジュールや場所を載せて、「今日どこにいるか」を伝えられます。",
        plan: "FREE〜",
      },
      {
        group: "お店を伝える",
        Icon: Megaphone,
        title: "お知らせ",
        text: "新メニュー・お休み・イベントのお知らせを、お店のページにすぐ出せます。",
        plan: "FREE〜",
      },
      {
        group: "お客さんを呼ぶ",
        Icon: Ticket,
        title: "クーポン",
        text: "お客さんはページで受け取り、お店で見せて使います。無人のお店なら、お客さんが自分で「使う」を押す形にもできます。",
        plan: "FREE〜",
      },
      {
        group: "会計・相談",
        Icon: CreditCard,
        title: "レジ",
        text: "現金・スマホ払い・iPhoneのカードタッチで会計できます。売上はまとめて確認できます。",
        plan: "STANDARD〜",
      },
      {
        group: "お客さんを呼ぶ",
        Icon: CalendarDays,
        title: "イベント・ゲーム",
        text: "ワークショップなどのイベントを掲載して当日受付。お店めぐりラリーのスポットとして、お客さんを呼ぶこともできます。",
      },
      {
        group: "会計・相談",
        Icon: UserPlus,
        title: "掲載のご相談",
        text: "はじめての掲載で迷ったら、お問い合わせからお気軽にご相談ください。",
        href: "/contact",
        linkLabel: "相談する",
      },
    ],
    faqs: [
      {
        q: "費用はかかりますか？",
        a: "FREEプランなら、公開中の掲載1件まで無料です。レジを使うときや、たくさん掲載したいときはSTANDARDプラン（月額980円）が必要です。",
      },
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
