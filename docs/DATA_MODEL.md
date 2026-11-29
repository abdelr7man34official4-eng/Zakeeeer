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
| `studySessions/{sessionId}` | missionId, missionTitle, subjectId, studySeconds, breakSeconds, startedAt, endedAt | صاحبه، إنشاء فقط |

## مقترح للمراحل القادمة (غير منفذ، وتُكتب قواعده في مرحلته)
| المطلوب | المسار المقترح | المرحلة |
|---|---|---|
| Libraries | `libraries/{uid}` | 4 |
| Books | `libraries/{uid}/books/{missionId}` (المعرف يمنع تكرار الكتاب) | 4 |
| XP | `users/{uid}/progress/summary` | 5 |
| Rewards | `users/{uid}/rewards/{sourceId}` (المعرف يمنع تكرار المكافأة) | 5 |
| Achievements | `users/{uid}/achievements/{achievementId}` | 5 |
| StudyRooms | `studyRooms/{roomId}` و`studyRooms/{roomId}/members/{uid}` | 6 |
| RoomMessages | `studyRooms/{roomId}/messages/{id}` | 6 |
| Friends | `friendRequests/{from_to}` و`friendships/{pairId}` | 7 |
