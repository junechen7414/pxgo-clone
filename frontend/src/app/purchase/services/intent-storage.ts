import { inject, Injectable, InjectionToken } from '@angular/core';
import { ApiError, isApiError, isIntent, isReceipt, isRecord,
  PurchaseIntent, PurchaseReceipt, receiptMatches } from '../models/purchase-types';

type BrowserStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
const storageContract = { key: 'pxgo.purchase-intent.v1', version: 1 } as const;

/** 以函式延後讀取 accessor，讓 private mode／封鎖儲存的例外也能被處理。 */
export const SESSION_STORAGE = new InjectionToken<() => BrowserStorage>('session storage', {
  providedIn: 'root', factory: () => () => globalThis.sessionStorage,
});

export type SavedOutcome =
  | { readonly kind: 'pending' }
  | { readonly kind: 'receipt'; readonly receipt: PurchaseReceipt }
  | { readonly kind: 'rejected'; readonly problem: ApiError }
  | { readonly kind: 'stopped' };

export interface SavedPurchase {
  readonly version: typeof storageContract.version;
  readonly origin: string;
  readonly intent: PurchaseIntent;
  readonly outcome: SavedOutcome;
}

export type RestoredPurchase =
  | { readonly kind: 'empty' }
  | { readonly kind: 'saved'; readonly value: SavedPurchase }
  | { readonly kind: 'blocked' }
  | { readonly kind: 'unavailable' };

/**
 * 只保存本分頁最近一次意圖，不是歷史或可靠備份。
 * 每次儲存是一筆完整 JSON，失敗不刪舊資料、不吞掉待確認狀態。
 * 瀏覽器輸入視為不可信；版本／來源／必要內容不符時停止，不自動清空重買。
 */
@Injectable({ providedIn: 'root' })
export class IntentStorage {
  private readonly access = inject(SESSION_STORAGE);

  read(): RestoredPurchase {
    let raw: string | null;
    try {
      raw = this.access().getItem(storageContract.key);
    } catch {
      return { kind: 'unavailable' };
    }
    if (raw === null) return { kind: 'empty' };
    try {
      const value: unknown = JSON.parse(raw);
      return this.isSaved(value) ? { kind: 'saved', value } : { kind: 'blocked' };
    } catch {
      return { kind: 'blocked' };
    }
  }

  /** @returns false 時不得把首次意圖送出；已收到的 receipt 仍然有效。 */
  save(intent: PurchaseIntent, outcome: SavedOutcome): boolean {
    try {
      const value: SavedPurchase = { version: storageContract.version, origin: location.origin, intent, outcome };
      this.access().setItem(storageContract.key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  /** 僅由流程在明確另買或開始新一輪測試時清除；本身不推論舊交易未提交。 */
  clear(): boolean {
    try {
      this.access().removeItem(storageContract.key);
      return true;
    } catch {
      return false;
    }
  }

  private isSaved(value: unknown): value is SavedPurchase {
    if (!isRecord(value) || value['version'] !== storageContract.version || value['origin'] !== location.origin
        || !isIntent(value['intent']) || !isRecord(value['outcome'])) return false;
    const intent = value['intent'];
    const outcome = value['outcome'];
    switch (outcome['kind']) {
      case 'pending':
      case 'stopped': return true;
      case 'rejected': return isApiError(outcome['problem']);
      case 'receipt': return isReceipt(outcome['receipt']) && receiptMatches(outcome['receipt'], intent['request']);
      default: return false;
    }
  }
}
