import { watchNotes as source } from "../services/notes.service.js";
import { createLiveStore } from "./live-store.js";

const store = createLiveStore((uid, emit, fail) => source(uid, emit, fail), { notes: [] });
export const watchNotes = store.watch, retryNotes = store.retry, resetNotes = store.reset;
