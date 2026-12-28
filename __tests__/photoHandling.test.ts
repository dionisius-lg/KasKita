import {
  extractStoragePath,
  validateReceiptImage,
  uploadReceiptPhoto,
  processPendingReceiptPhotos,
  cleanupOldReceiptPhotos,
} from '../src/services/photoService';
import { supabase } from '../src/services/supabase';
import { database } from '../src/database';

describe('Task 9: Photo Handling & Auto-Cleanup (02-FUNCTIONAL-REQ & 08-OFFLINE-SYNC)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('extractStoragePath', () => {
    it('should extract relative storage path from full Supabase public URL', () => {
      const fullUrl =
        'https://xyz.supabase.co/storage/v1/object/public/receipts/user-123/receipt_1700000.jpg';
      expect(extractStoragePath(fullUrl)).toBe('user-123/receipt_1700000.jpg');
    });

    it('should strip query parameters from URL', () => {
      const fullUrlWithParams =
        'https://xyz.supabase.co/storage/v1/object/public/receipts/household/struk.jpg?token=123';
      expect(extractStoragePath(fullUrlWithParams)).toBe('household/struk.jpg');
    });

    it('should return relative path untouched if already relative', () => {
      const relPath = 'household/1700000_abc.jpg';
      expect(extractStoragePath(relPath)).toBe('household/1700000_abc.jpg');
    });

    it('should return empty string for falsy input', () => {
      expect(extractStoragePath('')).toBe('');
    });
  });

  describe('uploadReceiptPhoto', () => {
    it('should upload photo to "receipts" bucket and return public URL on success', async () => {
      const uploadMock = jest.fn().mockResolvedValue({
        data: { path: 'household/1700000_abc.jpg' },
        error: null,
      });
      const getPublicUrlMock = jest.fn().mockReturnValue({
        data: {
          publicUrl:
            'https://xyz.supabase.co/storage/v1/object/public/receipts/household/1700000_abc.jpg',
        },
      });

      jest.spyOn(supabase.storage, 'from').mockReturnValue({
        upload: uploadMock,
        getPublicUrl: getPublicUrlMock,
      } as any);

      const result = await uploadReceiptPhoto('file:///local/cache/photo.jpg', 'user-456');

      expect(result.success).toBe(true);
      expect(result.cloudUrl).toContain('https://xyz.supabase.co/storage/v1/object/public/receipts/');
      expect(uploadMock).toHaveBeenCalled();
    });

    it('should return error when Supabase storage upload fails', async () => {
      jest.spyOn(supabase.storage, 'from').mockReturnValue({
        upload: jest.fn().mockResolvedValue({
          data: null,
          error: { message: 'Storage bucket quota exceeded' },
        }),
      } as any);

      const result = await uploadReceiptPhoto('file:///local/photo.jpg');

      expect(result.success).toBe(false);
      expect(result.error).toBe('Storage bucket quota exceeded');
    });
  });

  describe('processPendingReceiptPhotos (Decoupled Background Upload)', () => {
    it('should upload pending local photos and update transactions in WatermelonDB', async () => {
      const mockTrx1 = {
        id: 'trx-1',
        userId: 'user-1',
        imageUrl: 'file:///local/images/struk1.jpg',
        update: jest.fn(async (cb) => {
          cb(mockTrx1);
        }),
      };
      const mockTrxAlreadyCloud = {
        id: 'trx-2',
        userId: 'user-1',
        imageUrl: 'https://xyz.supabase.co/receipts/cloud.jpg',
        update: jest.fn(),
      };

      jest.spyOn(database, 'get').mockReturnValue({
        query: jest.fn().mockReturnValue({
          fetch: jest.fn().mockResolvedValue([mockTrx1, mockTrxAlreadyCloud]),
        }),
      } as any);

      // Mock successful photo upload
      jest.spyOn(supabase.storage, 'from').mockReturnValue({
        upload: jest.fn().mockResolvedValue({ data: {}, error: null }),
        getPublicUrl: jest.fn().mockReturnValue({
          data: { publicUrl: 'https://xyz.supabase.co/receipts/uploaded.jpg' },
        }),
      } as any);

      const result = await processPendingReceiptPhotos();

      expect(result.processedCount).toBe(1);
      expect(result.failedCount).toBe(0);
      expect(mockTrx1.update).toHaveBeenCalled();
      expect(mockTrxAlreadyCloud.update).not.toHaveBeenCalled();
    });
  });

  describe('cleanupOldReceiptPhotos (90-day Auto-Cleanup)', () => {
    it('should delete storage files and clear photo reference for transactions > 90 days', async () => {
      const oldTrx = {
        id: 'trx-old-1',
        amount: 250000,
        note: 'Belanja Bulanan 4 Bulan Lalu',
        date: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).getTime(), // 100 days old
        imageUrl:
          'https://xyz.supabase.co/storage/v1/object/public/receipts/household/old_receipt.jpg',
        update: jest.fn(async (cb) => {
          cb(oldTrx);
        }),
      };

      jest.spyOn(database, 'get').mockReturnValue({
        query: jest.fn().mockReturnValue({
          fetch: jest.fn().mockResolvedValue([oldTrx]),
        }),
      } as any);

      const removeMock = jest.fn().mockResolvedValue({ error: null });
      jest.spyOn(supabase.storage, 'from').mockReturnValue({
        remove: removeMock,
      } as any);

      const result = await cleanupOldReceiptPhotos(90);

      expect(result.cleanedCount).toBe(1);
      expect(result.freedFilePaths).toContain('household/old_receipt.jpg');
      expect(removeMock).toHaveBeenCalledWith(['household/old_receipt.jpg']);
      // Text metadata remains intact
      expect(oldTrx.amount).toBe(250000);
      expect(oldTrx.note).toBe('Belanja Bulanan 4 Bulan Lalu');
      expect(oldTrx.imageUrl).toBeUndefined();
    });

    it('should handle zero old photos gracefully', async () => {
      jest.spyOn(database, 'get').mockReturnValue({
        query: jest.fn().mockReturnValue({
          fetch: jest.fn().mockResolvedValue([]),
        }),
      } as any);

      const removeMock = jest.fn();
      jest.spyOn(supabase.storage, 'from').mockReturnValue({
        remove: removeMock,
      } as any);

      const result = await cleanupOldReceiptPhotos(90);

      expect(result.cleanedCount).toBe(0);
      expect(result.freedFilePaths).toHaveLength(0);
      expect(removeMock).not.toHaveBeenCalled();
    });
  });

  describe('validateReceiptImage (Image-Only Upload Validation)', () => {
    it('should accept valid image MIME types and extensions', () => {
      expect(
        validateReceiptImage({
          uri: 'file:///cache/struk.jpg',
          type: 'image/jpeg',
          fileName: 'struk.jpg',
        }).valid
      ).toBe(true);

      expect(
        validateReceiptImage({
          uri: 'file:///cache/struk.png',
          type: 'image/png',
        }).valid
      ).toBe(true);

      expect(
        validateReceiptImage({
          uri: 'file:///cache/struk.webp',
        }).valid
      ).toBe(true);
    });

    it('should reject videos, documents, and unsupported file types', () => {
      expect(
        validateReceiptImage({
          uri: 'file:///cache/video.mp4',
          type: 'video/mp4',
        }).valid
      ).toBe(false);

      expect(
        validateReceiptImage({
          uri: 'file:///cache/invoice.pdf',
          type: 'application/pdf',
        }).valid
      ).toBe(false);

      expect(
        validateReceiptImage({
          uri: 'file:///cache/notes.docx',
          fileName: 'notes.docx',
        }).valid
      ).toBe(false);

      expect(
        validateReceiptImage({
          uri: 'file:///cache/vector.svg',
          type: 'image/svg+xml',
        }).valid
      ).toBe(false);
    });

    it('should block uploadReceiptPhoto when given a non-image URI or MIME type', async () => {
      const fromSpy = jest.spyOn(supabase.storage, 'from');
      const result = await uploadReceiptPhoto(
        'file:///local/video.mp4',
        'user-1',
        'video/mp4'
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('Format file tidak didukung');
      expect(fromSpy).not.toHaveBeenCalled();
    });
  });
});
