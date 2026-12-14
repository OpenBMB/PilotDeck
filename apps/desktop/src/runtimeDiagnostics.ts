import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';
import type { Readable } from 'node:stream';
import { classifyRuntimeError, redactDiagnostic } from '@pilotdeck/config';

const MAX_STDERR_CHARS = 16_384;
const MAX_EXCERPT_CHARS = 4_000;
const MAX_REPORT_CHARS = 1_048_576;

export function runtimeReportDirectory(logPath: string): string {
  return path.join(path.dirname(logPath), 'diagnostics');
}

// Set these before loading the CLI: a fatal error can happen during imports,
// before any JavaScript initialization or exception handler has run.
export function runtimeReportArguments(): string[] {
  return [
    '--report-on-fatalerror',
    '--report-exclude-env',
    '--report-compact',
    // Node 22's native report writer cannot open some Unicode paths on Windows.
    // The healthy parent persists this stream using Node's Unicode-aware fs API.
    '--report-filename=stderr',
  ];
}

// A pipe boundary can split both a UTF-8 character and the prefix used for
// redaction. Frame each pipe independently before logging or clipping text.
class RuntimeLines {
  private readonly decoder = new StringDecoder('utf8');
  private dropping = false;
  private pending = '';

  constructor(private readonly line: (text: string) => void) {}

  attach(stream: Readable | null): void {
    if (!stream) return;
    const finish = () => {
      stream.off('end', finish);
      stream.off('close', finish);
      this.consume(this.decoder.end() + '\n');
    };
    stream.on('data', (chunk: Buffer) => this.write(chunk));
    stream.once('end', finish);
    stream.once('close', finish);
  }

  write(chunk: Buffer): void { this.consume(this.decoder.write(chunk)); }
  partial(): string { return this.pending; }

  private consume(text: string): void {
    let start = 0;
    while (start < text.length) {
      const end = text.indexOf('\n', start);
      if (!this.dropping) {
        this.pending += text.slice(start, end < 0 ? undefined : end);
        if (this.pending.length > MAX_REPORT_CHARS) {
          // Do not log a suffix after discarding its redaction context.
          this.pending = '';
          this.dropping = true;
          this.line('[oversized runtime line omitted]');
        }
      }
      if (end < 0) break;
      if (!this.dropping) this.line(this.pending.replace(/\r$/, ''));
      this.pending = '';
      this.dropping = false;
      start = end + 1;
    }
  }
}

export class RuntimeProcessDiagnostics {
  readonly id = randomUUID();
  private readonly stderrLines = new RuntimeLines(line => this.recordStderr(line));
  private stderr = '';
  private fatalLine = '';
  private reportPath = '';
  private reportError = '';
  private phase: 'startup' | 'running' = 'startup';

  constructor(private readonly name: string, private readonly logPath: string,
    private readonly log: (text: string) => void = () => {}) {}

  attach(stdout: Readable | null, stderr: Readable | null): void {
    new RuntimeLines(line => { if (line.trim()) this.log(line); }).attach(stdout);
    this.stderrLines.attach(stderr);
  }

  captureStderr(chunk: Buffer): void {
    this.stderrLines.write(chunk);
  }

  private recordStderr(line: string): void {
    if (line.trim()) this.log(line);
    if (this.saveReport(line)) return;
    const safe = redactDiagnostic(line);
    const fatal = safe.match(/(?:FATAL ERROR:|Assertion failed:|Check failed:|# Fatal error in )[^\r\n]*/i)?.[0];
    this.fatalLine = fatal?.slice(0, 1_000) ?? this.fatalLine;
    // Amortize tail trimming across short stack frames and progress messages.
    this.stderr += safe + '\n';
    if (this.stderr.length > MAX_STDERR_CHARS * 2) this.stderr = this.stderr.slice(-MAX_STDERR_CHARS);
  }

  private saveReport(line: string): boolean {
    if (!line.startsWith('{"header":') || line.length > MAX_REPORT_CHARS) return false;
    let report: { header?: { nodejsVersion?: string }; javascriptHeap?: unknown };
    try { report = JSON.parse(line); } catch { return false; }
    if (typeof report?.header?.nodejsVersion !== 'string' || !report.javascriptHeap) return false;
    try {
      const directory = runtimeReportDirectory(this.logPath);
      fs.mkdirSync(directory, { recursive: true });
      const file = path.join(directory, `${this.name}-${this.id}.json`);
      fs.writeFileSync(file, `${line}\n`, { mode: 0o600 });
      this.reportPath = file;
    } catch (error) {
      // The original stderr stream is also written to runtime.log by the owner.
      this.reportError = `Could not save separate fatal report: ${String(error)}`;
    }
    return true;
  }

  markReady(): void {
    this.phase = 'running';
  }

  exited(code: number | null, signal: string | null, startupError?: string): string {
    return this.failure([
      `${this.name} exited code=${code ?? 'null'} signal=${signal ?? 'null'}`,
      startupError,
    ].filter(Boolean).join('\n'));
  }

  failure(detail: string): string {
    const stderr = this.stderr.slice(-MAX_STDERR_CHARS) + redactDiagnostic(this.stderrLines.partial());
    const evidence = `${this.fatalLine}\n${stderr}`;
    // Exit 134 alone does not distinguish OOM from aborts/assertions, notably
    // on Windows. Classify only when the child actually reported the cause.
    const diagnosticCode = classifyRuntimeError(new Error(detail), evidence);
    const oom = diagnosticCode === 'PD_RUNTIME_OUT_OF_MEMORY';
    const assertion = diagnosticCode === 'PD_RUNTIME_NATIVE_FAILURE';
    const category = oom ? 'OUT_OF_MEMORY' : assertion ? 'NATIVE_FAILURE' : 'PROCESS_FAILED';
    const cause = oom ? 'Node.js ran out of memory.'
      : assertion ? 'The runtime reported a native fatal error or assertion.' : '';
    const fatal = this.fatalLine.slice(0, 1_000);
    const tail = stderr.trim().slice(-MAX_EXCERPT_CHARS);
    const excerpt = fatal && !tail.includes(fatal) ? `${fatal}\n…\n${tail}` : tail;
    return redactDiagnostic([
      `[${this.name.toUpperCase()}_${category}] phase=${this.phase} diagnostic=${this.id}`,
      `Error code: ${diagnosticCode}`,
      detail,
      cause,
      excerpt,
      this.reportError,
      `Runtime log: ${this.logPath}`,
      this.reportPath ? `Fatal report: ${this.reportPath}` : '',
    ].filter(Boolean).join('\n'));
  }
}

