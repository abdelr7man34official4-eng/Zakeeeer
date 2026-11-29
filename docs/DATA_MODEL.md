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

## مقترح للمراحل القادمة (غير منفذ، وتُكتب قواعده في مرحلته)
| المطلوب | المسار المقترح | المرحلة |
|---|---|---|
| StudyRooms | `studyRooms/{roomId}` و`studyRooms/{roomId}/members/{uid}` | 6 |
| RoomMessages | `studyRooms/{roomId}/messages/{id}` | 6 |
| Friends | `friendRequests/{from_to}` و`friendships/{pairId}` | 7 |
