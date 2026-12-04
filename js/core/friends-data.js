import { watchFriends, clearProfileCache } from "../services/friends.service.js";
import { watchChallenges } from "../services/challenges.service.js";
import { createLiveStore } from "./live-store.js";

const friends = createLiveStore(watchFriends, { friends: [], incoming: [], outgoing: [] });
const challenges = createLiveStore(watchChallenges, { challenges: [] });
export const { watch: watchFriendsData, retry: retryFriendsData } = friends;
export const { watch: watchChallengesData, retry: retryChallengesData } = challenges;

export function resetSocialData() {
  friends.reset();
  challenges.reset();
  clearProfileCache();
}
