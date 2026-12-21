// Path names are evidence for the reviewer. Restrict the contents we read
// locally, without interpreting a path mentioned in an argument as access.
const privatePath = /(?:^|[\\/])(?:\.env(?:\.[\w.-]*)?|\.ssh|\.git|\.aws|\.pilotdeck|\.npmrc|\.gnupg|\.config|\.github|\.vscode|\.bashrc|\.zshrc|id_rsa|credentials?|pilotdeck\.yaml|permissions\.json|\.gitmodules)(?:[\\/]|$)|\.(?:pem|key|p12|pfx)$/iu;

export function protectedInspectionPath(path: string) {
  return privatePath.test(path) || sensitive(path);
}

// Match credentials and assignments, not discussions of credentials. Covers
// JSON properties, CLI flags, header values, URL parameters and inline text.
const assignment = /(?:password|passwd|pass[-_ ]?phrase|access[-_ ]?key(?:[-_ ]?id)?|authorization|cookie|token|api[-_ ]?key|secret|private[-_ ]?key|credential|sessionid|密码|密钥|令牌|凭据|验证码)["']?\s*(?:[:=：]|是|\bis\b)\s*["']?\s*[^\s"',}\]]|--(?:password|pass[-_]?phrase|access[-_]?key(?:[-_]?id)?|token|api-key|secret)\s+\S|[?&](?:auth|sig|signature|key|code)=\S/iu;
const credential = /(?:\bbearer\s+[a-z0-9._~+/=-]+|\bbasic\s+[a-z0-9+/]{8,}={0,2}|(?<![a-z0-9])(?:sk|gh[pousr])[-_][\w-]{8,}|:\/\/[^/?#\s]+@|-----BEGIN [^-\n]*PRIVATE KEY|data:[^,]*;base64)/iu;

export function sensitive(value: string) {
  const text = value.replace(/\\"/g, '"');
  if (credential.test(text) || assignment.test(text)) return true;
  if (!/%[0-9a-f]{2}/i.test(text)) return false;
  const decoded = text.replace(/%[0-9a-f]{2}/gi, code => String.fromCharCode(parseInt(code.slice(1), 16)));
  return credential.test(decoded) || assignment.test(decoded);
}
