# تقرير الأمان (ذاكر)

## ما الذي فُحص وما النتيجة
| البند | النتيجة |
|---|---|
| مفاتيح API | مفتاح Firebase للويب **ليس سراً** (مصمم ليكون ظاهراً). الحماية في القواعد + تقييد المفتاح (انظر تحت). لا توجد أي مفاتيح خادم أو Service Account في الكود. |
| env variables | لا يوجد `.env` ولا build. `.gitignore` يمنع `.env` و`serviceAccount*.json`. |
| Admin routes | لا توجد صفحات أو أدوار إدارة. لا شيء لتأمينه. |
| Authentication | Firebase Auth (بريد + كلمة مرور) وكل صفحة خاصة تتطلب دخولاً. |
| بيانات كل مستخدم له فقط | القواعد: `isOwner(uid)` على كل مجموعة خاصة، والأصدقاء لقراءة محددة فقط، والغرف للأعضاء. |
| Sanitize للفورم | كل المدخلات تمر على `validators` في الواجهة، **والقواعد تتحقق من الطول والنوع في السيرفر** (الأهم). |
| XSS | لا `innerHTML` ببيانات مستخدم إطلاقاً (الموجود يخص رسوماً ثابتة). كل النصوص تدخل عبر `textContent`. أُضيف CSP مفعّل. |
| Rate limiting | Firebase يحمي من التخمين على الخادم، وأضفنا تهدئة بعد 5 محاولات خاطئة من الجهاز (30ث تتضاعف حتى 5د). قواعد Firestore تحدّ الكتابة المتكررة (مكافآت مرة واحدة، سقف يومي). لحماية أقوى فعّل **App Check** (تحت). |
| CORS | لا يوجد backend خاص بنا. الطلبات كلها إلى Firebase. |
| Security headers | **كانت غائبة بعد الانتقال إلى Cloudflare** (كانت في `firebase.json` فقط). أُضيف ملف `_headers` فيه CSP مفعّل وHSTS وnosniff وFrame DENY وغيرها. |
| Debug mode | لا `console.log` ولا وضع تطوير في الكود. |
| Dependencies | لا npm. المكتبة الوحيدة Firebase من CDN، رُقّيت من 13.3.0 إلى **13.5.0** (13.5.1 صدرت قبل أقل من أسبوعين فتجنبناها مؤقتاً). |
| ملفات زائدة/مكشوفة | الموقع كان ينشر `firestore.rules` و`firebase.json` و`docs` و`README`. أُضيف `.assetsignore` فلا تُنشر. |
| الداتابيس | قواعد Firestore صارمة: افتراضياً مرفوض، مجموعات الغرف لا تُعرض كقائمة، المكافآت تُحسب بالقواعد لا بالعميل. |
| كلمات المرور | يتولاها Firebase Auth (تجزئة scrypt مع salt). التطبيق لا يرى كلمة المرور ولا يخزنها. |
| git history | **لا أستطيع فحصه من هنا** (الملف لا يحتوي مجلد .git). نفّذ الأوامر تحت. |

## أشياء لازم تعملها أنت من لوحات التحكم
1. **قيّد مفتاح API:** Google Cloud Console ← APIs & Services ← Credentials ← مفتاح Browser ← Application restrictions: HTTP referrers، وأضف `https://zaker.z-r.workers.dev/*` (و`https://abdelr7man34official4-eng.github.io/*` لو ما زلت تستخدمه). ثم API restrictions: اترك Identity Toolkit وCloud Firestore وToken Service فقط.
2. **Firebase Authentication ← Settings ← Authorized domains:** أبقِ نطاقاتك فقط واحذف أي نطاق لا تعرفه.
3. **Authentication ← Settings ← User actions:** فعّل *Email enumeration protection*.
4. **App Check** (يمنع الاستخدام من خارج موقعك): Firebase Console ← App Check ← سجّل الموقع بـ reCAPTCHA Enterprise، وراقب أسبوعاً قبل ما تفعّل *Enforce*. (يحتاج تعديل بسيط في الكود، أخبرني لو أردت.)
5. **انشر `firestore.rules`** من Rules ← Publish.
6. **Budget alert** في Google Cloud لتنبيهك لو زادت الفاتورة.

## فحص git history (من جهازك)
```bash
git log --all --oneline -- .env "serviceAccount*.json" "*.pem" "*.key"
git log --all -p -S"private_key" --oneline | head
git log --all -p -S"AIza" --oneline | head      # مفتاح الويب متوقع ظهوره، وهذا طبيعي
# أداة آلية:
npx gitleaks detect --source . -v
```
لو ظهر Service Account أو مفتاح سري: ألغِه فوراً من Google Cloud وأنشئ بديلاً، لأن حذفه من الملفات لا يمحوه من التاريخ.

## ملاحظة عن CSP
السياسة مفعّلة (ليست Report-Only). لو ظهرت صفحة بيضاء بعد النشر وفي Console رسالة `Content Security Policy`، غيّر اسم الرأس في `_headers` إلى `Content-Security-Policy-Report-Only` مؤقتاً وأخبرني بالرسالة.


## إضافة: خادم الذكاء الاصطناعي (`/api/ai`)
- المفاتيح (إن وُجدت) أسرار في Cloudflare ولا تصل للمتصفح أبداً.
- كل طلب يتحقق من رمز Firebase (توقيع RS256 + `aud`/`iss`/`exp`)، فلا يستخدمه غير المسجّلين، ويرفض الطلبات القادمة من نطاق آخر (Origin).
- تحديد المدخلات في الخادم: عدد الصور ≤ 4 للطلب وبصيغ JPEG/PNG/WebP فقط، النص ≤ 30 ألف حرف للطلب، الأسئلة ≤ 10 للطلب. نص المحاضرة يُعامل كبيانات لا كتعليمات (يوضع في رسالة المستخدم لا في تعليمات النظام).
- تحديد المعدّل: 24 طلب/10 دقائق/مستخدم داخل الـ Worker + اقتراح قاعدة Rate Limiting في Cloudflare.
- عرض المذكرة يبني العناصر بـ `textContent` (لا `innerHTML`)، فلا يمكن حقن HTML أو سكربت عبر المحاضرة.
- قواعد Firestore للمذكرات: صاحبها فقط، حد أقصى للأحجام، والتعديل المسموح حفظ بنك الأسئلة فقط.
