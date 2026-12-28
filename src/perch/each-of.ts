const AT_ONCE = 16; // the connector allows 32

/** Does the same to every item, a few at a time, and answers in their order. One failure ends it all. */
export async function eachOf<T, R>(items: T[], work: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  const queue = items.entries();
  let failed = false;
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (const [i, item] of queue) {
        if (failed) return;
        try {
          results[i] = await work(item);
        } catch (error) {
          failed = true;
          throw error;
        }
      }
    }),
  );
  return results;
}
