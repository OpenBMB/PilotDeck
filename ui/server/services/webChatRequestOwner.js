/** Tracks original chat message callbacks independently of socket lifetime. */
export function createWebChatRequestOwner() {
  const pending = new Set();
  let stopping = false;
  let disposal;
  const admit = () => {
    if (stopping) return null;
    let resolve;
    const completed = new Promise(done => {resolve = done;});
    pending.add(completed);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      pending.delete(completed);
      resolve();
    };
  };
  const disposeAsync = () => {
    if (disposal) return disposal;
    stopping = true;
    disposal = Promise.all([...pending]).then(() => {});
    return disposal;
  };
  return {admit, disposeAsync, get isDisposed() {return stopping;}};
}
