import type {PresignProjectImageResponse} from '@/lib/api';

/* Browser-to-S3 uploads. Files never pass through the /api proxy, because
   Vercel caps a function's request body at 4.5 MB (413), well below an
   ordinary phone photo. The API only hands out a presigned POST policy. */

export const MAX_UPLOAD_IMAGE_BYTES = 10 * 1024 * 1024;
export const UPLOAD_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'] as const;
export type UploadImageType = (typeof UPLOAD_IMAGE_TYPES)[number];

// Mirrors the backend's resize_project_image, so every stored photo looks alike.
const IMAGE_MAX_EDGE = 1600;
const IMAGE_QUALITY = 0.82;

export function isUploadImageType(type: string): type is UploadImageType {
  return (UPLOAD_IMAGE_TYPES as readonly string[]).includes(type);
}

/**
 * Shrink a photo to a JPEG whose longest side is at most 1600px. Falls back
 * to the original file if the browser can't decode it (e.g. AVIF on older
 * Safari); S3's policy still caps that at 10 MB.
 */
export async function resizeImageForUpload(file: File, name = 'photo.jpg'): Promise<File> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'});
  } catch {
    return file;
  }
  try {
    const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    if (!context) return file;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', IMAGE_QUALITY));
    return blob ? new File([blob], name, {type: 'image/jpeg'}) : file;
  } finally {
    bitmap.close();
  }
}

/** POST a file to S3 with the policy the API presigned. */
export async function postToS3(presigned: PresignProjectImageResponse, file: Blob): Promise<void> {
  const form = new FormData();
  for (const [name, value] of Object.entries(presigned.upload_fields)) form.append(name, value);
  // S3 ignores every field after `file`, so it must be appended last.
  form.append('file', file);
  const response = await fetch(presigned.upload_url, {method: 'POST', body: form});
  if (!response.ok) {
    throw new Error(`S3 upload failed with ${response.status}: ${await response.text()}`);
  }
}
