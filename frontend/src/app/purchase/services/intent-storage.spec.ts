import { TestBed } from '@angular/core/testing';
import { IntentStorage, SESSION_STORAGE } from './intent-storage';
import { MemoryStorage } from '../../../../testing/memory-storage';
import { purchaseIntent } from '../../../../testing/purchase-data';

const persistedKey = 'pxgo.purchase-intent.v1';

describe('同分頁原意圖保存', () => {
  function createStorage(memory: MemoryStorage): IntentStorage {
    TestBed.configureTestingModule({ providers: [{ provide: SESSION_STORAGE, useValue: () => memory }] });
    return TestBed.inject(IntentStorage);
  }

  it('儲存 accessor 被封鎖時回報 unavailable，不假裝沒有舊意圖', () => {
    TestBed.configureTestingModule({ providers: [{ provide: SESSION_STORAGE, useValue: () => {
      throw new Error('blocked accessor');
    } }] });
    const storage = TestBed.inject(IntentStorage);
    expect(storage.read()).toEqual({ kind: 'unavailable' });
    expect(storage.save(purchaseIntent(), { kind: 'pending' })).toBe(false);
    expect(storage.clear()).toBe(false);
  });

  it('寫入與還原同一份原要求，來源或版本不符則停止，不刪除資料', () => {
    const memory = new MemoryStorage();
    const storage = createStorage(memory);
    const intent = purchaseIntent();
    expect(storage.read()).toEqual({ kind: 'empty' });
    expect(storage.save(intent, { kind: 'pending' })).toBe(true);
    expect(storage.read()).toMatchObject({ kind: 'saved', value: { intent, outcome: { kind: 'pending' } } });
    const raw = memory.entries.get(persistedKey);
    if (!raw) throw new Error('Saving must use the existing v1 key');
    const stored = JSON.parse(raw);
    expect(stored.version).toBe(1);
    for (const invalid of [{ ...stored, version: 2 }, { ...stored, origin: 'http://different.invalid' },
      { ...stored, outcome: { kind: 'unknown' } }]) {
      memory.entries.set(persistedKey, JSON.stringify(invalid));
      expect(storage.read()).toEqual({ kind: 'blocked' });
      expect(memory.entries.size).toBe(1);
    }
  });

  it('讀取方法拋錯與JSON損毀分別回unavailable與blocked，均不清資料', () => {
    const memory = new MemoryStorage();
    const storage = createStorage(memory);
    memory.entries.set(persistedKey, '{broken');
    memory.readsFail = true;
    expect(storage.read()).toEqual({ kind: 'unavailable' });
    memory.readsFail = false;
    expect(storage.read()).toEqual({ kind: 'blocked' });
    expect(memory.entries.get(persistedKey)).toBe('{broken');
  });

  it('失敗的寫入或清除不丟掉原紀錄，明確清除成功後才為空', () => {
    const memory = new MemoryStorage();
    const storage = createStorage(memory);
    expect(storage.save(purchaseIntent(), { kind: 'pending' })).toBe(true);
    const original = memory.entries.get(persistedKey);
    memory.writesFail = true;
    expect(storage.save(purchaseIntent(), { kind: 'stopped' })).toBe(false);
    expect(memory.entries.get(persistedKey)).toBe(original);
    memory.clearsFail = true;
    expect(storage.clear()).toBe(false);
    expect(memory.entries.get(persistedKey)).toBe(original);
    memory.clearsFail = false;
    expect(storage.clear()).toBe(true);
    expect(storage.read()).toEqual({ kind: 'empty' });
  });

  it.each([
    { key: 'not-a-uuid' }, { context: { buyerId: 0, scopeToken: 'invalid' } },
    { request: { items: [] } }, { names: { 101: 123 } },
  ])('損毀的原意圖不因外層version有效就還原：%j', patch => {
    const memory = new MemoryStorage();
    const storage = createStorage(memory);
    const value = { version: 1, origin: location.origin, intent: { ...purchaseIntent(), ...patch },
      outcome: { kind: 'pending' } };
    memory.entries.set(persistedKey, JSON.stringify(value));
    expect(storage.read()).toEqual({ kind: 'blocked' });
    expect(memory.entries.size).toBe(1);
  });
});
