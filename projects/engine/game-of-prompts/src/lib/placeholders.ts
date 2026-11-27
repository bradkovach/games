const PLACEHOLDER = /\{(\d+)\}/g;

export interface PromptSegment {
  /** True for a filled-in answer (shown underlined). */
  answer: boolean;
  text: string;
}

/**
 * How many cards a prompt needs: its highest `{n}` plus one.
 * Prompts without a blank still take one answer.
 */
export function countPlaceholders(text: string): number {
  let max = -1;
  for (const match of text.matchAll(PLACEHOLDER)) {
    max = Math.max(max, Number(match[1]));
  }
  return Math.max(1, max + 1);
}

/**
 * Splits a prompt into text and answers. Unfilled blanks show as
 * `____`; a prompt with no blank gets its answer appended.
 */
export function renderPrompt(
  text: string,
  answers: readonly string[],
): PromptSegment[] {
  const segments: PromptSegment[] = [];
  let last = 0;
  let found = false;
  for (const match of text.matchAll(PLACEHOLDER)) {
    found = true;
    if (match.index > last) {
      segments.push({
        answer: false,
        text: text.slice(last, match.index),
      });
    }
    const answer = answers[Number(match[1])];
    segments.push({ answer: true, text: answer ?? '____' });
    last = match.index + match[0].length;
  }
  if (last < text.length) {
    segments.push({ answer: false, text: text.slice(last) });
  }
  if (!found && answers.length > 0) {
    segments.push({ answer: false, text: ' ' });
    segments.push({ answer: true, text: answers.join(' / ') });
  }
  return segments;
}
