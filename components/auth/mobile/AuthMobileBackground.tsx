/** モバイルのログイン画面の背景：はじめの画面とそろえた、あたたかい生成りとほんのりした金色 */
export function AuthMobileBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 min-[900px]:hidden"
      aria-hidden
      style={{
        background:
          "radial-gradient(120% 60% at 90% 0%, rgba(232,200,120,.30) 0%, rgba(232,200,120,0) 60%)," +
          "radial-gradient(110% 55% at 0% 100%, rgba(222,186,110,.24) 0%, rgba(222,186,110,0) 62%)," +
          "linear-gradient(135deg, #FFFEFB 0%, #FFFAF2 35%, #FFFDF9 60%, #FDF7EC 100%)",
      }}
    />
  );
}
