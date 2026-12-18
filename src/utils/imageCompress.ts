/**
 * Spark planında Cloud Storage gerektirmeden Firestore içinde güvenli boyutta
 * fotoğraf saklamak için görseli istemci tarafında JPEG data URL'e sıkıştırır.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension = 720,
  quality = 0.65
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Görsel yüklenemedi."));
      image.src = objectUrl;
    });

    const scale = Math.min(
      1,
      maxDimension / Math.max(img.width || 1, img.height || 1)
    );
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas bağlamı oluşturulamadı.");
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length > 220_000) {
      dataUrl = canvas.toDataURL("image/jpeg", 0.45);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
