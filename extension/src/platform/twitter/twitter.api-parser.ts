/**
 * X / Twitter timeline API parser — orchestrator.
 *
 * Iterates the normalised instruction array, dispatches per entry type
 * (TimelineTimelineItem, TimelineTimelineModule, TimelinePinEntry), and
 * delegates the actual tweet-shape decoding to the tweet module.
 *
 * Decomposition:
 *   - twitter.api-parser.url-matcher  — isXTimelineUrl predicate
 *   - twitter.api-parser.instructions — extractInstructions (response shapes)
 *   - twitter.api-parser.tweet        — parseTweetResult + item-content unwrap
 *   - twitter.api-parser (this)       — parseXTimelineResponse loop
 */

import type { RawObservation } from '../../shared/types/observation.types';

import { extractInstructions } from './twitter.api-parser.instructions';
import { extractTweetResultFromItemContent, parseTweetResult } from './twitter.api-parser.tweet';

export { isXTimelineUrl } from './twitter.api-parser.url-matcher';

export function parseXTimelineResponse(body: unknown, sessionId: string): RawObservation[] {
  const instructions = extractInstructions(body);
  const observations: RawObservation[] = [];

  for (const raw of instructions) {
    const instruction = raw as Record<string, unknown>;

    if (instruction.type === 'TimelineAddEntries') {
      collectFromEntries(
        (instruction.entries as Array<Record<string, unknown>>) ?? [],
        sessionId,
        observations
      );
    }

    // Pinned entry (single)
    if (instruction.type === 'TimelinePinEntry') {
      const entry = instruction.entry as Record<string, unknown> | undefined;
      const obs = parseEntry(entry, sessionId);
      observations.push(...obs);
    }
  }

  return observations;
}

function collectFromEntries(
  entries: Array<Record<string, unknown>>,
  sessionId: string,
  observations: RawObservation[]
): void {
  for (const entry of entries) {
    observations.push(...parseEntry(entry, sessionId));
  }
}

function parseEntry(
  entry: Record<string, unknown> | undefined,
  sessionId: string
): RawObservation[] {
  const content = entry?.content as Record<string, unknown> | undefined;
  if (!content) return [];

  const contentType = (content.entryType ?? content.__typename) as string | undefined;
  console.log(
    '[DISSIPATE D_] entry typename:',
    content.__typename,
    'entryType:',
    content.entryType
  );

  if (contentType === 'TimelineTimelineItem') {
    const ic = content.itemContent as Record<string, unknown> | undefined;
    return parseItemContent(ic, sessionId);
  }

  if (contentType === 'TimelineTimelineModule') {
    const collected: RawObservation[] = [];
    const items = (content.items as Array<Record<string, unknown>>) ?? [];
    for (const moduleItem of items) {
      const ic = (moduleItem.item as Record<string, unknown>)?.itemContent as
        | Record<string, unknown>
        | undefined;
      collected.push(...parseItemContent(ic, sessionId));
    }
    return collected;
  }

  return [];
}

function parseItemContent(
  ic: Record<string, unknown> | undefined,
  sessionId: string
): RawObservation[] {
  if (!ic) return [];
  const result = extractTweetResultFromItemContent(ic);
  if (!result) return [];
  const obs = parseTweetResult(result, sessionId);
  return obs ? [obs] : [];
}
