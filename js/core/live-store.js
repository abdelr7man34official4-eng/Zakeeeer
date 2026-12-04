/** مخزن حي: متابعة واحدة لكل مستخدم تشترك فيها الصفحات */
export function createLiveStore(source, initial) {
  const empty = () => ({ status: "loading", ...initial, error: null });
  let data = empty();
  let owner = null;
  let stop = null;
  let generation = 0;
  const listeners = new Set();
  const publish = (next) => { data = next; listeners.forEach((fn) => fn(data)); };

  function reset() {
    generation++;
    stop?.();
    stop = null;
    owner = null;
    data = empty();
  }

  async function start(uid) {
    reset();
    owner = uid;
    const mine = generation;
    const fail = (error) => {
      console.error(error);
      if (mine !== generation) return;
      stop?.();
      owner = null; // يسمح بإعادة المحاولة
      publish({ ...empty(), status: "error", error });
    };
    try {
      const unsubscribe = await source(uid, (next) => {
        if (mine === generation) publish({ ...next, status: "ready", error: null });
      }, fail);
      if (mine === generation) stop = unsubscribe; else unsubscribe();
    } catch (error) { fail(error); }
  }

  return {
    reset,
    watch(uid, listener) {
      if (owner !== uid) start(uid);
      listeners.add(listener);
      listener(data);
      return () => listeners.delete(listener);
    },
    retry(uid) {
      start(uid);
      publish(data);
    },
  };
}
