/** Run every teardown stage and retain the original failure plus readable cleanup details. */
export async function finishCleanup(
  primary: unknown,
  steps: readonly (readonly [string, () => void | Promise<void>])[],
): Promise<void> {
  const failures: Error[] = [];
  for (const [label, operation] of steps) {
    try { await operation(); }
    catch (error) { failures.push(new Error(`${label}: ${errorDetail(error)}`, { cause: error })); }
  }
  if (failures.length) {
    const errors = primary === undefined ? failures : [primary, ...failures];
    throw new AggregateError(errors, errors.map(errorDetail).join('\n'));
  }
  if (primary !== undefined) throw primary;
}

function errorDetail(error: unknown): string {
  if (error instanceof AggregateError && error.errors.length) return error.errors.map(errorDetail).join('; ');
  return error instanceof Error ? error.message : String(error);
}

/** A bounded operation; no lingering timeout can keep the worker alive after completion. */
export async function within<T>(operation: Promise<T>, milliseconds: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([operation, new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} exceeded ${milliseconds}ms`)), milliseconds);
    })]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
