import { watchStudyData } from "../services/missions.service.js";
import { createLiveStore } from "./live-store.js";

/** المهام والمواد */
const store = createLiveStore(watchStudyData, { missions: [], subjects: [], syncing: false, confirmed: false });
export const { watch: watchStudy, retry: retryStudy, reset: resetStudyData } = store;
