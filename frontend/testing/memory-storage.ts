/** Per-test sessionStorage substitute, including failures without silently losing prior data. */
export class MemoryStorage implements Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  readonly entries = new Map<string, string>();
  readsFail = false;
  writesFail = false;
  clearsFail = false;

  getItem(key: string): string | null {
    if (this.readsFail) throw new Error('Storage reads blocked');
    return this.entries.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    if (this.writesFail) throw new Error('Storage writes blocked');
    this.entries.set(key, value);
  }

  removeItem(key: string): void {
    if (this.clearsFail) throw new Error('Storage clearing blocked');
    this.entries.delete(key);
  }
}
