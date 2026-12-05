// Share one encoder slot across individual downloads and ZIP exports.
export function createClipExportQueue() {
  let tail: Promise<unknown> = Promise.resolve();
  return function enqueue<T>(task: () => Promise<T>, onStart: () => void = () => {}): Promise<T> {
    const result = tail.then(() => {
      onStart();
      return task();
    });
    // A failed clip must not block later downloads.
    tail = result.catch(() => {});
    return result;
  };
}

export const enqueueClipExport = createClipExportQueue();