import { watchStudyData } from "../services/missions.service.js";

/** مخزن المهام والمواد: متابعة واحدة لكل مستخدم تشترك فيها الصفحات */
const empty = () => ({ status: "loading", missions: [], subjects: [], syncing: false, error: null });
let data = empty();
let owner = null;
let stop = null;
let generation = 0;
const listeners = new Set();
const publish = (next) => { data = next; listeners.forEach((fn) => fn(data)); };

export function resetStudyData() {
  generation++;
  stop?.();
  stop = null;
  owner = null;
  data = empty();
}

async function start(uid) {
  resetStudyData();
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
    const unsubscribe = await watchStudyData(uid, (next) => {
      if (mine === generation) publish({ ...next, status: "ready", error: null });
    }, fail);
    if (mine === generation) stop = unsubscribe; else unsubscribe();
  } catch (error) { fail(error); }
}

export function watchStudy(uid, listener) {
  if (owner !== uid) start(uid);
  listeners.add(listener);
  listener(data);
  return () => listeners.delete(listener);
}

export function retryStudy(uid) {
  start(uid);
  publish(data);
}
