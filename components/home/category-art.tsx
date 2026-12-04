/* まちの情報のカテゴリ・タイルの挿絵（アーチ窓の中に入れる）。色は深い緑・金・生成り・テラコッタ・セージ */

export const CATEGORY_ART: Record<string, React.ReactNode> = {
  event: (
    <svg aria-hidden="true" width="80" height="64" viewBox="0 0 80 64">
 <path d="M40 12 v-8" stroke="#2f5a44" strokeWidth="1"/><path d="M40 4 l9 3 l-9 3z" fill="#c9a54e"/>
 <path d="M40 12 L14 30 H27z" fill="#d98b6f"/><path d="M40 12 L27 30 H40z" fill="#fbf5e6"/><path d="M40 12 L40 30 H53z" fill="#d98b6f"/><path d="M40 12 L53 30 H66z" fill="#fbf5e6"/>
 <path d="M40 12 L14 30 H66z" fill="none" stroke="#2f5a44" strokeWidth="1.1" strokeLinejoin="round"/>
 <circle cx="17.25" cy="30" r="3.25" fill="#d98b6f" stroke="#2f5a44" strokeWidth=".7"/><circle cx="23.75" cy="30" r="3.25" fill="#fbf5e6" stroke="#2f5a44" strokeWidth=".7"/><circle cx="30.25" cy="30" r="3.25" fill="#d98b6f" stroke="#2f5a44" strokeWidth=".7"/><circle cx="36.75" cy="30" r="3.25" fill="#fbf5e6" stroke="#2f5a44" strokeWidth=".7"/><circle cx="43.25" cy="30" r="3.25" fill="#d98b6f" stroke="#2f5a44" strokeWidth=".7"/><circle cx="49.75" cy="30" r="3.25" fill="#fbf5e6" stroke="#2f5a44" strokeWidth=".7"/><circle cx="56.25" cy="30" r="3.25" fill="#d98b6f" stroke="#2f5a44" strokeWidth=".7"/><circle cx="62.75" cy="30" r="3.25" fill="#fbf5e6" stroke="#2f5a44" strokeWidth=".7"/>
 <path d="M18 33 V56 M62 33 V56" stroke="#2f5a44" strokeWidth="1.4" strokeLinecap="round"/>
 <path d="M18 34 v3" stroke="#2f5a44" strokeWidth=".8"/><ellipse cx="18" cy="40" rx="3.2" ry="4.2" fill="#d98b6f" stroke="#2f5a44" strokeWidth=".8"/><path d="M15.5 40 h5" stroke="#fbf5e6" strokeWidth=".7"/>
 <path d="M62 34 v3" stroke="#2f5a44" strokeWidth=".8"/><ellipse cx="62" cy="40" rx="3.2" ry="4.2" fill="#d98b6f" stroke="#2f5a44" strokeWidth=".8"/><path d="M59.5 40 h5" stroke="#fbf5e6" strokeWidth=".7"/>
 <rect x="23" y="45" width="34" height="11" rx="1.5" fill="#fbf5e6" stroke="#2f5a44" strokeWidth="1.1"/>
 <path d="M23 49 h34" stroke="#2f5a44" strokeWidth=".7"/><circle cx="31" cy="44" r="2.6" fill="#c9a54e"/><circle cx="38" cy="43.5" r="2.2" fill="#a9c8a4"/><path d="M45 45 l3-5 l3 5z" fill="#d98b6f"/>
 <path d="M2 63 q10-5 19 0 t19 0 t19 0 t19 0" fill="#a9c8a4" opacity=".75"/>
</svg>
  ),
  kitchen: (
    <svg aria-hidden="true" width="86" height="62" viewBox="0 0 86 62">
 <ellipse cx="42" cy="55" rx="36" ry="2.6" fill="#2f5a44" opacity=".12"/>
 <path d="M8 46 V20 Q8 17 11 17 H56 V46 Z" fill="#fbf5e6" stroke="#2f5a44" strokeWidth="1.2" strokeLinejoin="round"/>
 <path d="M56 26 H66 Q70 26 72 30 L77 38 V46 H56 Z" fill="#a9c8a4" stroke="#2f5a44" strokeWidth="1.2" strokeLinejoin="round"/>
 <path d="M60 29 H66 Q68 29 69 31 L72 37 H60 Z" fill="#fff" stroke="#2f5a44" strokeWidth=".9"/>
 <path d="M8 40 H56" stroke="#2f5a44" strokeWidth=".8"/><rect x="8" y="40" width="48" height="6" fill="#a9c8a4" opacity=".55"/>
 <path d="M14 22 L10 11 H52 L50 22 Z" fill="#d98b6f" stroke="#2f5a44" strokeWidth="1" strokeLinejoin="round"/>
 <path d="M20 11 L22 22 M30 11 L31 22 M40 11 L40 22" stroke="#fbf5e6" strokeWidth="2"/>
 <path d="M14 22 L10 11 H52 L50 22 Z" fill="none" stroke="#2f5a44" strokeWidth="1" strokeLinejoin="round"/>
 <rect x="14" y="22" width="36" height="14" fill="#fff" stroke="#2f5a44" strokeWidth="1"/>
 <path d="M12 36 H52" stroke="#2f5a44" strokeWidth="2" strokeLinecap="round"/>
 <circle cx="22" cy="33" r="2.2" fill="#c9a54e"/><rect x="28" y="30" width="4" height="5" rx="1" fill="#d98b6f"/><circle cx="39" cy="33" r="2" fill="#a9c8a4" stroke="#2f5a44" strokeWidth=".5"/>
 <circle cx="20" cy="47" r="5.5" fill="#2f5a44"/><circle cx="20" cy="47" r="2.2" fill="#fbf5e6"/><circle cx="66" cy="47" r="5.5" fill="#2f5a44"/><circle cx="66" cy="47" r="2.2" fill="#fbf5e6"/>
 <path d="M79 54 L81 42 H76 L78 54" fill="none" stroke="#2f5a44" strokeWidth=".9"/><rect x="75.5" y="38" width="7" height="6" rx="1" fill="#c9a54e" stroke="#2f5a44" strokeWidth=".8"/>
</svg>
  ),
  store: (
    <svg aria-hidden="true" width="70" height="62" viewBox="0 0 70 62">
 <rect x="10" y="22" width="50" height="36" fill="#fbf5e6" stroke="#2f5a44" strokeWidth="1.2"/>
 <path d="M6 14 h58 l-4 11 h-50z" fill="#fbf5e6" stroke="#2f5a44" strokeWidth="1"/>
 <path d="M12 14 l-2 11 h8 l1-11z M28 14 l-1 11 h8 v-11z M44 14 v11 h8 l-1-11z" fill="#a9c8a4"/>
 <path d="M10 25 q4 4 8 0 q4 4 8 0 q4 4 8 0 q4 4 8 0 q4 4 8 0 q4 4 8 0" fill="none" stroke="#2f5a44" strokeWidth=".9"/>
 <rect x="29" y="36" width="12" height="22" rx="1" fill="#c9a54e" stroke="#2f5a44" strokeWidth="1"/><circle cx="38" cy="47" r="1" fill="#2f5a44"/>
 <rect x="15" y="33" width="10" height="10" rx="1" fill="#fff" stroke="#2f5a44" strokeWidth=".9"/><rect x="45" y="33" width="10" height="10" rx="1" fill="#fff" stroke="#2f5a44" strokeWidth=".9"/>
 <circle cx="56" cy="54" r="3.5" fill="#d98b6f"/><path d="M56 50 v-3" stroke="#2f5a44" strokeWidth=".9"/>
</svg>
  ),
  volunteer: (
    <svg aria-hidden="true" width="72" height="60" viewBox="0 0 72 60">
 <path d="M16 26 l26-14 v36 l-26-14z" fill="#fbf5e6" stroke="#2f5a44" strokeWidth="1.2" strokeLinejoin="round"/>
 <rect x="8" y="25" width="10" height="11" rx="2" fill="#d98b6f" stroke="#2f5a44" strokeWidth="1"/><path d="M17 36 l3 12 h6 l-3-12" fill="#c9a54e" stroke="#2f5a44" strokeWidth="1"/>
 <path d="M48 22 q6 9 0 18 M55 16 q10 15 0 30" fill="none" stroke="#c9a54e" strokeWidth="1.6" strokeLinecap="round"/>
 <path d="M60 8 l1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4z" fill="#c9a54e"/>
</svg>
  ),
  game: (
    <svg aria-hidden="true" width="70" height="60" viewBox="0 0 70 60">
 <g transform="rotate(-7 35 32)"><rect x="9" y="12" width="52" height="40" rx="5" fill="#fbf5e6" stroke="#2f5a44" strokeWidth="1.2"/>
 <path d="M9 22 h52" stroke="#2f5a44" strokeWidth=".8"/><circle cx="16" cy="17" r="1.6" fill="#c9a54e"/>
 <circle cx="22" cy="31" r="5" fill="#d98b6f" opacity=".9"/><circle cx="35" cy="31" r="5" fill="none" stroke="#2f5a44" strokeWidth="1" strokeDasharray="2 2"/><circle cx="48" cy="31" r="5" fill="#a9c8a4"/>
 <circle cx="22" cy="44" r="5" fill="none" stroke="#2f5a44" strokeWidth="1" strokeDasharray="2 2"/><circle cx="35" cy="44" r="5" fill="#c9a54e" opacity=".9"/>
 <path d="M48 39 l1.6 3.3 3.6.5-2.6 2.5.6 3.6-3.2-1.7-3.2 1.7.6-3.6-2.6-2.5 3.6-.5z" fill="#c9a54e"/></g>
</svg>
  ),
};
