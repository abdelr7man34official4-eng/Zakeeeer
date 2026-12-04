import { watchLibrary, applyBookChanges } from "../services/library.service.js";
import { createLiveStore } from "./live-store.js";
import { watchStudy } from "./study-data.js";
import { planSync } from "../utils/library-logic.js";
import { toast } from "../ui/toast.js";
import { errorMessage } from "../utils/errors.js";

const store = createLiveStore(watchLibrary, { books: [], look: null, confirmed: false });
export const { watch: watchLibraryData, retry: retryLibraryData } = store;

let stops = [];

export function stopLibrary() {
  stops.splice(0).forEach((stop) => stop());
  store.reset();
}

/** يبقي الكتب مطابقة للمهام المكتملة طوال فترة تسجيل الدخول */
export function startLibrary(uid) {
  stopLibrary();
  let study;
  let library;
  let busy = false;
  let again = false; // وصلت بيانات أثناء الكتابة
  let active = true;
  const failed = new Set(); // لا نكرر عملية رفضها السيرفر

  async function sync() {
    // نعتمد على بيانات مؤكدة من السيرفر فقط حتى لا نحذف كتاباً بالخطأ
    if (busy) { again = true; return; }
    if (!active || !study?.confirmed || !library?.confirmed) return;
    const plan = planSync(study.missions, study.subjects, library.books);
    const changes = [...plan.set, ...plan.remove.map((id) => ({ id }))]
      .map((c) => ({ ...c, key: JSON.stringify([c.id, c.data ?? null]) }))
      .filter((c) => !failed.has(c.key));
    if (!changes.length) return;
    busy = true;
    try {
      await applyBookChanges(uid, changes);
      const added = changes.filter((c) => c.isNew).length;
      if (added && active) toast(added === 1 ? "📚 أضيف كتاب جديد إلى مكتبتك." : `📚 أضيفت ${added} كتب إلى مكتبتك.`);
    } catch (error) {
      console.error(error);
      changes.forEach((c) => failed.add(c.key));
      if (active) toast(`تعذر تحديث المكتبة: ${errorMessage(error)}`, "error");
    } finally {
      busy = false;
      if (again) { again = false; sync(); }
    }
  }

  stops = [
    watchStudy(uid, (data) => { study = data; sync(); }),
    store.watch(uid, (data) => { library = data; sync(); }),
    () => { active = false; },
  ];
}
