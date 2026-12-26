import { watchPlannerDoc, savePlanner, TODOS_DOC } from "../services/planner.service.js";
import { PLANNER_YEAR } from "../utils/planner-logic.js";
import { createLiveStore } from "./live-store.js";

const year = createLiveStore((uid, emit, fail) => watchPlannerDoc(uid, String(PLANNER_YEAR), emit, fail), { doc: {}, syncing: false });
const todos = createLiveStore((uid, emit, fail) => watchPlannerDoc(uid, TODOS_DOC, emit, fail), { doc: {}, syncing: false });

export const watchYear = year.watch, retryYear = year.retry;
export const watchTodos = todos.watch, retryTodos = todos.retry;
export function resetPlannerData() { year.reset(); todos.reset(); }

export const saveYear = (uid, ops) => savePlanner(uid, String(PLANNER_YEAR), ops);
export const saveTodos = (uid, ops) => savePlanner(uid, TODOS_DOC, ops);
