import { watchSessions } from "../services/study.service.js";
import { createLiveStore } from "./live-store.js";

/** سجل الجلسات والمؤقت الجاري (منفصل حتى لا يؤثر خطؤه على صفحة المهام) */
const store = createLiveStore(watchSessions, { sessions: [], timer: null, confirmed: false });
export const { watch: watchSessionData, retry: retrySessionData, reset: resetSessionData } = store;
