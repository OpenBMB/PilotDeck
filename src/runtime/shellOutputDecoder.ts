import { TextDecoder } from "node:util";

export type ShellOutputDecoder = {
  decode(chunk: Buffer): string;
  flush(): string;
};

export function createShellOutputDecoder(platform = process.platform): ShellOutputDecoder {
  if (platform !== "win32") {
    const decoder = new TextDecoder("utf-8");
    return {
      decode: (chunk) => decoder.decode(chunk, { stream: true }),
      flush: () => decoder.decode(),
    };
  }

  return createWindowsShellOutputDecoder();
}

export function decodeShellOutput(chunk: Buffer): string {
  if (process.platform !== "win32") {
    return chunk.toString("utf8");
  }
  const decoder = createWindowsShellOutputDecoder();
  return decoder.decode(chunk) + decoder.flush();
}

function createWindowsShellOutputDecoder(): ShellOutputDecoder {
  const utf8Decoder = new TextDecoder("utf-8");
  let decoder: TextDecoder | undefined;
  let pending = Buffer.alloc(0);
  return {
    decode(chunk) {
      if (decoder) return decoder.decode(chunk, { stream: true });

      const first = pending.length ? 0 : chunk.findIndex(byte => byte >= 0x80);
      if (first === -1) return utf8Decoder.decode(chunk, { stream: true });

      const ascii = utf8Decoder.decode(chunk.subarray(0, first), { stream: true });
      const bytes = pending.length ? Buffer.concat([pending, chunk]) : chunk.subarray(first);
      decoder = detectWindowsEncoding(bytes, utf8Decoder);
      if (!decoder) {
        // Probe across transport chunks rather than committing on an ambiguous
        // first character. Bound buffering for commands without line breaks.
        pending = Buffer.from(bytes);
        return ascii;
      }

      pending = Buffer.alloc(0);
      return ascii + decoder.decode(bytes, { stream: true });
    },
    flush() {
      const selected = decoder ?? detectWindowsEncoding(pending, utf8Decoder, true) ?? utf8Decoder;
      const tail = decoder ? decoder.decode() : selected.decode(pending);
      pending = Buffer.alloc(0);
      return tail;
    },
  };
}

function detectWindowsEncoding(bytes: Buffer, utf8Decoder: TextDecoder, final = false): TextDecoder | undefined {
  // Strict decoding is only a probe. Once selected, the actual decoder must
  // accept arbitrary bytes, including a partial character at process exit.
  try {
    const probe = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
    probe.decode(bytes, { stream: true });
  } catch {
    try {
      return new TextDecoder("gb18030");
    } catch {
      // A Node build without this legacy encoding can still display lossy UTF-8.
    }
  }
  return final || bytes.includes(0x0a) || bytes.length >= 4096 ? utf8Decoder : undefined;
}
