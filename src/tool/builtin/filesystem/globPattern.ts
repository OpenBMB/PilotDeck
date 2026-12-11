import picomatch from "picomatch";

/** Linux path matching is independent of the desktop's host OS. */
export function globPatternToRegExp(pattern: string): RegExp {
  return picomatch.makeRe(pattern, {
    windows: false, dot: true, posix: true, literalBrackets: false,
    noext: true, debug: true,
  });
}
