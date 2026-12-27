const LEFT_SINGLE_CURLY_QUOTE = "\u2018";
const RIGHT_SINGLE_CURLY_QUOTE = "\u2019";
const LEFT_DOUBLE_CURLY_QUOTE = "\u201C";
const RIGHT_DOUBLE_CURLY_QUOTE = "\u201D";

/**
 * Normalize curly/smart quotes to their ASCII counterparts.
 */
export function normalizeQuotes(str: string): string {
  return str
    .replaceAll(LEFT_SINGLE_CURLY_QUOTE, "'")
    .replaceAll(RIGHT_SINGLE_CURLY_QUOTE, "'")
    .replaceAll(LEFT_DOUBLE_CURLY_QUOTE, '"')
    .replaceAll(RIGHT_DOUBLE_CURLY_QUOTE, '"');
}

/**
 * Strip trailing whitespace from every line, preserving line endings.
 */
export function stripTrailingWhitespace(str: string): string {
  const parts = str.split(/(\r\n|\n|\r)/);
  let result = "";
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    result += i % 2 === 0 ? part.replace(/\s+$/, "") : part;
  }
  return result;
}

/**
 * Find non-overlapping matches, tolerating smart quotes and LF/CRLF differences.
 * Quote normalization preserves offsets; newline alternatives match original bytes.
 */
export function findActualStrings(
  fileContent: string,
  searchString: string,
): { index: number; text: string }[] {
  if (!searchString) return [];
  for (const normalize of [(value: string) => value, normalizeQuotes]) {
    const pattern = normalize(searchString)
      .split(/\r?\n/)
      .map((line) => line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("\\r?\\n");
    const matches = Array.from(normalize(fileContent).matchAll(new RegExp(pattern, "g")), (match) => ({
      index: match.index,
      text: fileContent.slice(match.index, match.index + match[0].length),
    }));
    if (matches.length > 0) return matches;
  }
  return [];
}

export function replaceMatches(
  content: string,
  matches: ReturnType<typeof findActualStrings>,
  replacement: string,
): string {
  const defaultEnding = /\r?\n/.exec(content)?.[0] ?? "\n";
  const parts: string[] = [];
  let cursor = 0;
  for (const match of matches) {
    const ending = /\r?\n/.exec(match.text)?.[0] ?? defaultEnding;
    parts.push(content.slice(cursor, match.index), replacement.replace(/\r?\n/g, ending));
    cursor = match.index + match.text.length;
  }
  parts.push(content.slice(cursor));
  return parts.join("");
}

/**
 * Pre-process old_string and new_string before applying an edit.
 * - Strips trailing whitespace from new_string (except for markdown files).
 */
export function normalizeEditInput(
  absolutePath: string,
  oldString: string,
  newString: string,
): { oldString: string; newString: string } {
  const isMarkdown = /\.(md|mdx)$/i.test(absolutePath);
  return {
    oldString,
    newString: isMarkdown ? newString : stripTrailingWhitespace(newString),
  };
}
