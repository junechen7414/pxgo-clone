import { TestBed } from '@angular/core/testing';
import { IntentStorage, SESSION_STORAGE } from './intent-storage';
import { PurchaseIntent } from '../models/purchase-types';

const intent: PurchaseIntent = {
  key: '413123e6-0f2c-4ebe-9cd7-fca07bea43bb',
  context: { buyerId: 1, scopeToken: '887151c4-6a92-423b-9972-c5044d0bb017' },
  request: { items: [{ productId: 101, quantity: 2, agreedUnitPrice: 80 }] },
  names: { 101: '測試白米' },
};

describe('同分頁原意圖保存', () => {
  it('儲存 accessor 被封鎖時回報 unavailable，不假裝沒有舊意圖', () => {
    TestBed.configureTestingModule({ providers: [{ provide: SESSION_STORAGE, useValue: () => {
      throw new Error('blocked accessor');
    } }] });
    const storage = TestBed.inject(IntentStorage);
    expect(storage.read()).toEqual({ kind: 'unavailable' });
    expect(storage.save(intent, { kind: 'pending' })).toBe(false);
    expect(storage.clear()).toBe(false);
  });

  it('寫入與還原同一份原要求，來源或版本不符則停止，不刪除資料', () => {
    const memory = new Map<string, string>();
    TestBed.configureTestingModule({ providers: [{ provide: SESSION_STORAGE, useValue: () => ({
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, value),
      removeItem: (key: string) => memory.delete(key),
    }) }] });
    const storage = TestBed.inject(IntentStorage);
    expect(storage.read()).toEqual({ kind: 'empty' });
    expect(storage.save(intent, { kind: 'pending' })).toBe(true);
    expect(storage.read()).toMatchObject({ kind: 'saved', value: { intent, outcome: { kind: 'pending' } } });
    const raw = memory.get('pxgo.purchase-intent.v1')!;
    const stored = JSON.parse(raw);
    for (const invalid of [{ ...stored, version: 2 }, { ...stored, origin: 'http://different.invalid' },
      { ...stored, outcome: { kind: 'unknown' } }]) {
      memory.set('pxgo.purchase-intent.v1', JSON.stringify(invalid));
      expect(storage.read()).toEqual({ kind: 'blocked' });
      expect(memory.size).toBe(1);
    }
  });
});
