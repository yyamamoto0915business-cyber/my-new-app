/**
 * モバイルのログイン画面の背景：上の方に水彩のまち並み、下へいくほど生成りに溶かす。
 * 入力欄やボタンのまわりはすっきりさせ、上で雰囲気を出す。
 */
export function AuthMobileBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 min-[1100px]:hidden"
      aria-hidden
      style={{ background: "linear-gradient(135deg, #FFFEFB 0%, #FFFAF2 35%, #FFFDF9 60%, #FDF7EC 100%)" }}
    >
      <div
        className="absolute inset-x-0 top-0 h-[62vh]"
        style={{
          backgroundImage: "url(/auth/login-bg.png)",
          backgroundSize: "100% auto",
          backgroundPosition: "center -6vw",
          backgroundRepeat: "no-repeat",
          WebkitMaskImage: "linear-gradient(180deg, #000 0%, #000 38%, rgba(0,0,0,.35) 62%, transparent 100%)",
          maskImage: "linear-gradient(180deg, #000 0%, #000 38%, rgba(0,0,0,.35) 62%, transparent 100%)",
        }}
      />
      <div
        className="absolute inset-0"
        style={{ background: "radial-gradient(110% 55% at 0% 100%, rgba(222,186,110,.22) 0%, rgba(222,186,110,0) 62%)" }}
      />
    </div>
  );
}
