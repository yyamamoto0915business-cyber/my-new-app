/** 保存先（Supabase Storage のバケット）ごとの、送る写真の大きさ。上限より少し小さくしておく */
const LIMITS: Record<string, { maxSide: number; maxBytes: number }> = {
  avatars: { maxSide: 1024, maxBytes: 900 * 1024 }, // バケットの上限は 1MB
  "organizer-avatars": { maxSide: 1024, maxBytes: 900 * 1024 }, // 上限 5MB。アイコンなので小さくてよい
  "organizer-covers": { maxSide: 1920, maxBytes: 4 * 1024 * 1024 }, // 上限 10MB
  "organizer-gallery": { maxSide: 1920, maxBytes: 4 * 1024 * 1024 }, // 上限 10MB
};

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/gif": "gif",
  "image/webp": "webp",
};

/**
 * プロフィールの写真を、送る前にブラウザで保存先の上限に収まる大きさにする。
 * すでに小さいものはそのまま（PNG の透明も残る）。大きいものや、保存先が受け取らない形式（HEIC など）は JPEG にする。
 */
export async function prepareProfilePhoto(bucket: string, file: File): Promise<{ file: File; ext: string }> {
  const { maxSide, maxBytes } = LIMITS[bucket] ?? LIMITS.avatars;
  if (EXT[file.type] && file.size <= maxBytes) return { file, ext: EXT[file.type] };

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("この写真は読み込めませんでした。別の写真を選んでください"));
      el.src = url;
    });
    const fit = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    for (const scale of [fit, fit * 0.75, fit * 0.5]) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.85, 0.75, 0.65]) {
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
        if (blob && blob.size <= maxBytes) {
          return { file: new File([blob], "photo.jpg", { type: "image/jpeg" }), ext: "jpg" };
        }
      }
    }
    throw new Error("写真を小さくできませんでした。別の写真を選んでください");
  } finally {
    URL.revokeObjectURL(url);
  }
}
