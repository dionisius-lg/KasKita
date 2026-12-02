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
  userId?: string
): Promise<PhotoUploadResult> {
  try {
    const cleanUserId = userId || 'household';
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(2, 8);
    const fileName = `${cleanUserId}/${timestamp}_${randomStr}.jpg`;

    const formData = new FormData();
    formData.append('file', {
      uri: localUri,
      name: `${timestamp}_${randomStr}.jpg`,
      type: 'image/jpeg',
    } as any);

    const { error } = await supabase.storage
      .from('receipts')
      .upload(fileName, formData, {
        contentType: 'image/jpeg',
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
