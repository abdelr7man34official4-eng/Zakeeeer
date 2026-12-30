// مهام طويلة (تلخيص، توليد أسئلة) تعيش خارج الصفحة: لو أعاد التطبيق رسم الصفحة أو خرجت منها وعدت،
// تكمل المهمة ولا تضيع. الصفحة تشترك فيها وقت ما تُفتح.
const jobs = new Map();

export const getJob = (key) => jobs.get(key) ?? null;
export const clearJob = (key) => { jobs.delete(key); };
export const cancelJob = (key) => { jobs.get(key)?.abort.abort(); };
export const subscribeJob = (job, fn) => { job.listeners.add(fn); return () => job.listeners.delete(fn); };

/** run({signal, report}) تُرجع النتيجة. report(تقدم) يُبلغ المشتركين */
export function startJob(key, run) {
  const job = { key, status: "running", progress: null, result: null, error: null, listeners: new Set(), abort: new AbortController() };
  const emit = () => job.listeners.forEach((fn) => fn(job));
  jobs.set(key, job);
  job.promise = (async () => {
    try { job.result = await run({ signal: job.abort.signal, report: (p) => { job.progress = p; emit(); } }); job.status = "done"; }
    catch (error) { job.error = error; job.status = "error"; }
    emit();
  })();
  return job;
}
