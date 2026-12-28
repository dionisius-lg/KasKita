import { database } from '../database';
import { supabase } from './supabase';
import { Transaction } from '../database/models';
import { Q } from '@nozbe/watermelondb';

export interface PhotoUploadResult {
  success: boolean;
  cloudUrl?: string;
  filePath?: string;
  error?: string;
}

export interface PhotoCleanupResult {
  cleanedCount: number;
  freedFilePaths: string[];
  error?: string;
}

export interface ImageValidationInput {
  uri?: string | null;
  type?: string | null;
  fileName?: string | null;
}

export interface ImageValidationResult {
  valid: boolean;
  mimeType: string;
  extension: string;
  error?: string;
}

const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

const ALLOWED_IMAGE_EXTENSIONS: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
};

/**
 * Validates that a selected or captured file is a supported raster image
 * (JPG, PNG, WEBP, HEIC/HEIF) and rejects videos, documents, or other files.
 */
export function validateReceiptImage(
  input: ImageValidationInput
): ImageValidationResult {
  const uri = (input.uri || '').trim();
  const mimeType = (input.type || '').trim().toLowerCase();
  const fileName = (input.fileName || '').trim();

  if (!uri) {
    return {
      valid: false,
      mimeType: '',
      extension: '',
      error: 'File gambar tidak ditemukan.',
    };
  }

  // Reject explicit non-image MIME types (e.g. video/*, application/pdf, text/*)
  if (mimeType) {
    const extFromMime = ALLOWED_IMAGE_MIME_TYPES[mimeType];
    if (!extFromMime) {
      return {
        valid: false,
        mimeType,
        extension: '',
        error:
          'Format file tidak didukung. Hanya file gambar (JPG, PNG, WEBP, HEIC) yang diperbolehkan.',
      };
    }
    return {
      valid: true,
      mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType,
      extension: extFromMime,
    };
  }

  // Fallback to extension check from fileName or uri (strip query params)
  const target = (fileName || uri).split('?')[0].split('#')[0];
  const lastDot = target.lastIndexOf('.');
  const ext = lastDot !== -1 ? target.slice(lastDot + 1).toLowerCase() : '';

  if (ext && ALLOWED_IMAGE_EXTENSIONS[ext]) {
    return {
      valid: true,
      mimeType: ALLOWED_IMAGE_EXTENSIONS[ext],
      extension: ext === 'jpeg' ? 'jpg' : ext,
    };
  }

  // Allow content:// or ph:// URIs from native photo pickers only when no non-image extension exists
  if (!ext && (uri.startsWith('content://') || uri.startsWith('ph://'))) {
    return {
      valid: true,
      mimeType: 'image/jpeg',
      extension: 'jpg',
    };
  }

  return {
    valid: false,
    mimeType: '',
    extension: '',
    error:
      'Format file tidak valid. Hanya file gambar (JPG, PNG, WEBP, HEIC) yang diperbolehkan.',
  };
}

/**
 * Extracts storage relative file path from public Supabase URL or path.
 * Example:
 * https://xyz.supabase.co/storage/v1/object/public/receipts/household/123_abc.jpg
 * -> 'household/123_abc.jpg'
 */
export function extractStoragePath(urlOrPath: string): string {
  if (!urlOrPath) return '';
  const marker = '/receipts/';
  const index = urlOrPath.indexOf(marker);
  if (index !== -1) {
    return urlOrPath.substring(index + marker.length).split('?')[0];
  }
  return urlOrPath;
}

/**
 * Upload a single receipt photo to Supabase Storage bucket 'receipts'.
 */
export async function uploadReceiptPhoto(
  localUri: string,
  userId?: string,
  mimeType?: string
): Promise<PhotoUploadResult> {
  try {
    const validation = validateReceiptImage({ uri: localUri, type: mimeType });
    if (!validation.valid) {
      return {
        success: false,
        error: validation.error || 'Format file harus berupa gambar.',
      };
    }

    const cleanUserId = userId || 'household';
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(2, 8);
    const ext = validation.extension || 'jpg';
    const contentType = validation.mimeType || 'image/jpeg';
    const fileName = `${cleanUserId}/${timestamp}_${randomStr}.${ext}`;

    const formData = new FormData();
    formData.append('file', {
      uri: localUri,
      name: `${timestamp}_${randomStr}.${ext}`,
      type: contentType,
    } as any);

    const { error } = await supabase.storage
      .from('receipts')
      .upload(fileName, formData, {
        contentType,
        upsert: true,
      });

    if (error) {
      return { success: false, error: error.message };
    }

    const { data: publicData } = supabase.storage
      .from('receipts')
      .getPublicUrl(fileName);

    return {
      success: true,
      cloudUrl: publicData.publicUrl,
      filePath: fileName,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Gagal mengunggah foto struk.',
    };
  }
}

/**
 * Process all pending receipt photos in WatermelonDB that have local URIs
 * and upload them to Supabase Storage in the background.
 * Once uploaded, updates image_url to the cloud URL.
 */
export async function processPendingReceiptPhotos(): Promise<{
  processedCount: number;
  failedCount: number;
}> {
  if (!database) {
    return { processedCount: 0, failedCount: 0 };
  }

  let processedCount = 0;
  let failedCount = 0;

  try {
    const transactions = await database
      .get<Transaction>('transactions')
      .query(Q.where('image_url', Q.notEq(null)))
      .fetch();

    // Filter transactions having local file URI
    const pendingTransactions = transactions.filter(
      (t) => t.imageUrl && !t.imageUrl.startsWith('http')
    );

    for (const trx of pendingTransactions) {
      if (!trx.imageUrl) continue;

      const uploadResult = await uploadReceiptPhoto(trx.imageUrl, trx.userId);

      if (uploadResult.success && uploadResult.cloudUrl) {
        await database.write(async () => {
          await trx.update((t) => {
            t.imageUrl = uploadResult.cloudUrl;
          });
        });
        processedCount++;
      } else {
        failedCount++;
      }
    }
  } catch (err) {
    console.warn('[processPendingReceiptPhotos] Error processing photos:', err);
  }

  return { processedCount, failedCount };
}

/**
 * Auto-cleanup receipt photos older than retentionDays (default: 90 days / 3 months).
 * - Clears local photo references on matching transactions.
 * - Removes remote files from Supabase Storage to preserve the 1GB quota.
 * - Keeps all transaction text metadata (amount, date, note, category) intact.
 */
export async function cleanupOldReceiptPhotos(
  retentionDays: number = 90
): Promise<PhotoCleanupResult> {
  if (!database) {
    return { cleanedCount: 0, freedFilePaths: [] };
  }

  const cutoffDate = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const freedFilePaths: string[] = [];
  let cleanedCount = 0;

  try {
    const transactions = await database
      .get<Transaction>('transactions')
      .query(
        Q.where('date', Q.lt(cutoffDate.getTime())),
        Q.where('image_url', Q.notEq(null))
      )
      .fetch();

    for (const trx of transactions) {
      if (!trx.imageUrl) continue;

      const storagePath = extractStoragePath(trx.imageUrl);
      if (storagePath && !storagePath.startsWith('file://')) {
        freedFilePaths.push(storagePath);
      }

      // Remove photo reference locally while keeping text data intact
      await database.write(async () => {
        await trx.update((t) => {
          t.imageUrl = undefined;
        });
      });

      cleanedCount++;
    }

    // Free remote quota on Supabase Storage
    if (freedFilePaths.length > 0) {
      const { error } = await supabase.storage
        .from('receipts')
        .remove(freedFilePaths);

      if (error) {
        console.warn('[cleanupOldReceiptPhotos] Supabase remove warning:', error.message);
      }
    }
  } catch (err: any) {
    console.warn('[cleanupOldReceiptPhotos] Cleanup exception:', err);
    return {
      cleanedCount,
      freedFilePaths,
      error: err?.message,
    };
  }

  return { cleanedCount, freedFilePaths };
}
