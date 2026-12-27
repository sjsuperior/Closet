/**
 * Compresses and resizes an uploaded image file to a crisp, storage-friendly JPEG data URL.
 * Keeping photos under ~900px preserves visual fidelity while allowing dozens or hundreds
 * of garments to fit comfortably in free browser IndexedDB storage.
 */
export async function compressImageFile(file: File, maxDimension = 900, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('The selected file does not appear to be a valid image.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        // Soft light gray studio backing for transparent PNGs
        ctx.fillStyle = '#F2F2F0';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export function estimateBytes(value: unknown): number {
  try {
    return new Blob([JSON.stringify(value)]).size;
  } catch {
    return 0;
  }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function dataUrlByteSize(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  return Math.floor((base64.length * 3) / 4);
}

/**
 * Computes a deterministic SHA-256 fingerprint (with lightweight fallback)
 * to catch duplicate uploads across the same batch and existing closet items.
 */
export async function computeImageHash(dataUrl: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(dataUrl);
      const buf = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    }
  } catch {
    // Fallback below if subtle crypto is unavailable
  }
  let h1 = 0xdeadbeef ^ dataUrl.length;
  let h2 = 0x41c6ce57 ^ dataUrl.length;
  for (let i = 0; i < dataUrl.length; i++) {
    const ch = dataUrl.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return `${(h2 >>> 0).toString(16).padStart(8, '0')}${(h1 >>> 0).toString(16).padStart(8, '0')}_${dataUrl.length}`;
}

export interface PreparedBulkImage {
  displayImageUrl: string;
  aiImageUrl: string;
  aiSizeBytes: number;
  imageHash: string;
}

/**
 * Creates two local copies for each bulk-uploaded photograph:
 * - displayImageUrl: crisp high-quality JPEG (up to 1000px) saved in IndexedDB
 * - aiImageUrl: compact JPEG kept comfortably below Cloudflare Worker / Groq size limits
 */
export async function prepareBulkImagePair(file: File, maxAiBytes = 460_000): Promise<PreparedBulkImage> {
  const displayImageUrl = await compressImageFile(file, 1000, 0.85);
  let aiImageUrl = await compressImageFile(file, 768, 0.78);
  let aiSizeBytes = dataUrlByteSize(aiImageUrl);

  if (aiSizeBytes > maxAiBytes) {
    aiImageUrl = await compressImageFile(file, 640, 0.68);
    aiSizeBytes = dataUrlByteSize(aiImageUrl);
  }
  if (aiSizeBytes > maxAiBytes) {
    aiImageUrl = await compressImageFile(file, 520, 0.58);
    aiSizeBytes = dataUrlByteSize(aiImageUrl);
  }

  const imageHash = await computeImageHash(displayImageUrl);
  return {
    displayImageUrl,
    aiImageUrl,
    aiSizeBytes,
    imageHash,
  };
}

