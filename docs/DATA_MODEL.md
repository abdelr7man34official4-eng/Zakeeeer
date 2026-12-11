# بنية البيانات

## المنفذ في المرحلة الأولى
| المسار | الحقول | القراءة | الكتابة |
|---|---|---|---|
| `users/{uid}` | email, settings{theme, reduceMotion, dailyGoalMinutes}, createdAt, updatedAt | صاحبه | صاحبه (الإعدادات فقط بعد الإنشاء) |
| `profiles/{uid}` | displayName, nameLower, university, major, bio, avatar, createdAt, updatedAt | أي مسجل دخول (بالمعرف) | صاحبه |

## المنفذ في المرحلة الثانية
| المسار | الحقول | الصلاحية |
|---|---|---|
| `users/{uid}/subjects/{id}` | name, color, createdAt, updatedAt | صاحبها |
| `users/{uid}/missions/{id}` | title, subjectId, description, estimatedMinutes, unitType, unitCount, difficulty, priority, dueDate, status, completedAt, createdAt, updatedAt | صاحبها |

`completedAt` يُكتب بوقت السيرفر فقط، وستعتمد عليه المكتبة والنقاط لاحقاً.

## المنفذ في المرحلة الثالثة (كلها تحت `users/{uid}`)
| المسار | الحقول | الصلاحية |
|---|---|---|
| `timer/active` | sessionId, missionId, missionTitle, subjectId, state, startedAt, segmentStartedAt, studySeconds, breakSeconds | صاحبه، بزيادة وقت محكومة بساعة السيرفر |
| `timer/clock` | at | صاحبه (لقياس ساعة السيرفر) |
| `studySessions/{sessionId}` | missionId, missionTitle, subjectId, studySeconds, breakSeconds, startedAt, endedAt, (offline) | صاحبه، إنشاء فقط. `missionId = "free"` للمذاكرة الحرة. `offline: true` لجلسة ذُوكرت بدون إنترنت وحدّها الأعلى مقيّد بآخر قياس لـ `timer/clock` |

## المنفذ في المرحلة الرابعة
| المسار | الحقول | الصلاحية |
|---|---|---|
| `libraries/{uid}` | wood, wall, decor, updatedAt | صاحبها |
| `libraries/{uid}/books/{missionId}` | title, subjectId, subjectName, color, completedAt | صاحبها، بشرط مطابقة مهمة مكتملة |

المكتبة منفصلة عن المهام حتى يمكن لاحقاً السماح للأصدقاء بزيارتها دون كشف المهام.

## المنفذ في المرحلة الخامسة (تحت `users/{uid}`)
| المسار | الحقول | الصلاحية |
|---|---|---|
| `progress/summary` | xp, spent, owned, missions, sessions, studySeconds, missionDay, missionsToday, studyDay, dayStudy, streak, bestStreak, goalDay, lastReward, updatedAt | صاحبه، والتغيير مقيد بمكافأة أو شراء |
| `rewards/{type_sourceId}` | type, sourceId, amount, createdAt | صاحبه، إنشاء فقط |
| `achievements/{id}` | unlockedAt | صاحبه، إنشاء فقط عند تحقق الشرط |

## المنفذ في المرحلة السادسة
| المسار | الحقول | الصلاحية |
|---|---|---|
| `studyRooms/{code}` | name, ownerId, ownerName, durationMinutes, maxMembers, memberCount, status, startedAt, endedAt, createdAt | قراءة بالكود لأي مسجل (بدون قائمة)، والتعديل مقيد بالمضيف أو الانضمام أو المغادرة أو انتهاء الوقت |
| `studyRooms/{code}/members/{uid}` | displayName, avatar, status, joinedAt | يقرؤها الأعضاء، وكل عضو يعدل حالته فقط |
| `studyRooms/{code}/messages/{id}` | uid, name, text, createdAt | الأعضاء، إنشاء فقط |
| `users/{uid}/myRooms/{code}` | name, createdAt | صاحبها |

## المنفذ في المرحلة السابعة
| المسار | الحقول | الصلاحية |
|---|---|---|
| `friendRequests/{from_to}` | from, to, createdAt | يقرؤها الطرفان؛ ينشئها المرسل فقط (بشرط ألا يكونا صديقين ولا طلب معاكس)؛ يحذفها الطرفان |
| `friendships/{pairId}` | users[2], createdAt | يقرؤها الطرفان؛ تُنشأ بقبول طلب موجود مع حذفه في الدفعة نفسها؛ يحذفها أي طرف. `pairId` = المعرفان مرتبين مفصولين بـ `_` |
| `scores/{period}_{uid}` | uid, period (`w2969` أسبوع، `m202612` شهر), points, missions, lastReward, updatedAt | قراءة بالمعرف لأي مسجل (لا قائمة)؛ لا تزيد إلا مع مكافأة جديدة تُنشأ في نفس الدفعة، وبقيمتها |
| `challenges/{id}` | title, creatorId, period, participants[], members[], createdAt | يقرؤها المشاركون؛ المنشئ يحذف؛ المدعو يقبل (يضيف نفسه إلى members) أو يرفض/ينسحب |

للأصدقاء فقط (إضافة إلى المالك): قراءة `libraries/{uid}` و`libraries/{uid}/books` و`users/{uid}/progress/summary` و`users/{uid}/achievements`.
`profiles` صارت قابلة للبحث بحد أقصى 20 نتيجة لكل استعلام.

الأسبوع: يبدأ السبت. `week = floor((day − 2) / 7)` حيث `day = floor((ms + 2h) / يوم)`. الشهر: `year*100 + month` بعد إضافة ساعتين (UTC+2).

## المرحلة الثامنة: صورة البروفايل
- `profiles/{uid}.photo` (اختياري): نص `data:image/jpeg;base64,...` حتى 16000 حرف. يُحذف الحقل لإزالة الصورة.
- `studyRooms/{code}/members/{uid}.photo` (اختياري): نسخة من الصورة وقت الانضمام.
- لا Cloud Storage (يحتاج Blaze).

## مقترح للمراحل القادمة
لا شيء إضافي مقترح. المرحلة 8 اختبار نهائي ومراجعة.

## ورقة المواد (إضافة على المرحلة الثانية)
`users/{uid}/subjects/{id}` صار يقبل حقلاً اختيارياً `done` (true/false) يعني "خلّصت مذاكرة المادة". لا يوجد مجموعة جديدة، والمواد هي نفسها المستخدمة في المهام. القاعدة: `done` إن وُجد يجب أن يكون منطقياً (bool)، وباقي الشروط كما هي. العلامة لا تمنح نقاطاً حتى لا يمكن تكرار الضغط لجمع نقاط.
