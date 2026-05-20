export type GraphEndpoint = 'FollowersTimeline' | 'FollowingTimeline';

export interface RawGraphAccount {
  restId: string;
  screenName: string;
  followersCount: number;
  friendsCount: number;
  createdAt: string;
}

/* eslint-disable @typescript-eslint/no-explicit-any */

const GRAPH_RESOLVERS: Record<GraphEndpoint, (data: any) => any> = {
  FollowersTimeline: (d) => d?.data?.user?.result?.timeline?.timeline,
  FollowingTimeline: (d) => d?.data?.user?.result?.timeline?.timeline,
};

function parseOneUser(result: any): RawGraphAccount | null {
  if (!result) return null;
  if (result.__typename !== 'User') return null;
  if (!result.rest_id) return null;

  const legacy = result.legacy;
  const core = result.core;

  const screenName = core?.screen_name ?? legacy?.screen_name ?? '';
  const createdAt = core?.created_at ?? legacy?.created_at ?? '';
  const followersCount = legacy?.followers_count ?? 0;
  const friendsCount = legacy?.friends_count ?? 0;

  return {
    restId: result.rest_id,
    screenName,
    followersCount,
    friendsCount,
    createdAt,
  };
}

export function parseGraphAccountsFromResponse(
  responseJson: unknown,
  endpoint: GraphEndpoint,
): RawGraphAccount[] {
  const resolver = GRAPH_RESOLVERS[endpoint];
  if (!resolver) return [];

  const timeline = resolver(responseJson);
  if (!timeline) return [];

  const instructions = timeline.instructions ?? [];
  const accounts: RawGraphAccount[] = [];
  const seenIds = new Set<string>();

  for (const instruction of instructions) {
    const entries: any[] = instruction.entries ?? [];

    for (const entry of entries) {
      const content = entry?.content;
      if (!content) continue;

      // User entries have itemContent with user_results
      const userResult = content?.itemContent?.user_results?.result;
      if (!userResult) continue;

      const account = parseOneUser(userResult);
      if (account && !seenIds.has(account.restId)) {
        seenIds.add(account.restId);
        accounts.push(account);
      }
    }
  }

  return accounts;
}

export function extractBottomCursor(
  responseJson: unknown,
  endpoint: GraphEndpoint,
): string | null {
  const resolver = GRAPH_RESOLVERS[endpoint];
  if (!resolver) return null;

  const timeline = resolver(responseJson);
  if (!timeline) return null;

  const instructions = timeline.instructions ?? [];

  for (const instruction of instructions) {
    const entries: any[] = instruction.entries ?? [];

    for (const entry of entries) {
      const content = entry?.content;
      if (content?.cursorType === 'Bottom' && content?.value) {
        return content.value;
      }
    }
  }

  return null;
}
