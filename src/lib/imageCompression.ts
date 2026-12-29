export interface CompressedImage {
  blob: Blob;
  dataUrl: string;
  sizeKb: number;
  mimeType: string;
}

/**
 * Compresse une photo côté client en WebP (max 1280px) avant upload.
 * Une photo de smartphone de 4 Mo passe à ~80-150 Ko -> 1 Go gratuit = ~8 000 photos.
 */
export async function compressPhoto(file: File, maxDimension = 1280, quality = 0.78): Promise<CompressedImage> {
  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Impossible de lire l'image sélectionnée."));
      el.src = imageUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexte graphique indisponible.');
    ctx.drawImage(img, 0, 0, width, height);

    const mimeType = canvas.toDataURL('image/webp').startsWith('data:image/webp')
      ? 'image/webp'
      : 'image/jpeg';

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Échec de la compression image.'))),
        mimeType,
        quality,
      );
    });

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Échec de la lecture de la photo compressée.'));
      reader.readAsDataURL(blob);
    });

    return {
      blob,
      dataUrl,
      sizeKb: Math.max(1, Math.round(blob.size / 1024)),
      mimeType,
    };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
