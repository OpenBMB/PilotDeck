/** Strip VT sequences before buffering/paging, including sequences split by PTY events. */
export class TerminalTextStream {
  private state: "text" | "escape" | "csi" | "string" | "stringEscape" | "intermediate" = "text";

  write(chunk: string): string {
    let output = "";
    for (const char of chunk) {
      if (this.state === "string") {
        if (char === "\x07" || char === "\x9c") this.state = "text";
        else if (char === "\x1b") this.state = "stringEscape";
      } else if (this.state === "stringEscape") {
        this.state = char === "\\" || char === "\x9c" || char === "\x07" ? "text" : "string";
      } else if (this.state === "csi") {
        if (char >= "@" && char <= "~") this.state = "text";
      } else if (this.state === "intermediate") {
        if (char >= "0" && char <= "~") this.state = "text";
      } else if (this.state === "escape") {
        if (char === "[") this.state = "csi";
        else if ("]PX^_".includes(char)) this.state = "string";
        else this.state = char >= " " && char <= "/" ? "intermediate" : "text";
      } else if (char === "\x1b") this.state = "escape";
      else if (char === "\x9b") this.state = "csi";
      else if ("\x90\x98\x9d\x9e\x9f".includes(char)) this.state = "string";
      else if (char !== "\x07" && char !== "\x9c") output += char;
    }
    return output;
  }
}
