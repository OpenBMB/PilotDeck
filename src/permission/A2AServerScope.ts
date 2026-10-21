import { timingSafeEqual } from "node:crypto";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute } from "node:path";

export type A2AServerScopeConfiguration = {
  token: string;
  projectRoot: string;
  skills: readonly string[];
};

export type A2AServerScopeRequest = {
  authorization?: string;
  projectRoot?: string;
  skillIds?: readonly string[];
};

export type A2AServerScope = {
  readonly projectRoot: string;
  readonly skills: readonly string[];
  authorize(request: A2AServerScopeRequest): Promise<void>;
};

export class A2AServerScopeError extends Error {
  constructor(readonly code: "INVALID_SERVER_SCOPE" | "UNAUTHENTICATED" | "PROJECT_SCOPE_DENIED" | "SKILL_SCOPE_DENIED") {
    super({
      INVALID_SERVER_SCOPE: "Invalid A2A server scope configuration.",
      UNAUTHENTICATED: "A2A server authentication is required.",
      PROJECT_SCOPE_DENIED: "A2A project scope is not authorized.",
      SKILL_SCOPE_DENIED: "A2A skill scope is not authorized.",
    }[code]);
    this.name = "A2AServerScopeError";
  }
}

/** Host configuration is the authority; Agent Cards and request metadata grant nothing. */
export async function createA2AServerScope(configuration: A2AServerScopeConfiguration): Promise<A2AServerScope> {
  if (!configuration || typeof configuration.token !== "string"
    || !/^[A-Za-z0-9\-._~+/]+=*$/.test(configuration.token)
    || typeof configuration.projectRoot !== "string" || !isAbsolute(configuration.projectRoot)
    || !Array.isArray(configuration.skills)
    || configuration.skills.some(skill => typeof skill !== "string" || !skill.trim() || skill !== skill.trim())) {
    throw new A2AServerScopeError("INVALID_SERVER_SCOPE");
  }
  let projectRoot: string;
  try {
    projectRoot = await realpath(configuration.projectRoot);
    if (!(await stat(projectRoot)).isDirectory()) throw new Error("Not a directory");
  } catch {
    // Configuration failures share a public code without exposing filesystem details.
    throw new A2AServerScopeError("INVALID_SERVER_SCOPE");
  }
  const credential = Buffer.from(`Bearer ${configuration.token}`, "utf8");
  const skills = Object.freeze([...new Set(configuration.skills)]);
  const allowedSkills = new Set(skills);
  return Object.freeze({
    projectRoot,
    skills,
    async authorize(request: A2AServerScopeRequest): Promise<void> {
      const authorization = typeof request?.authorization === "string" ? request.authorization : "";
      const supplied = Buffer.from(authorization, "utf8");
      if (supplied.length !== credential.length || !timingSafeEqual(supplied, credential)) {
        throw new A2AServerScopeError("UNAUTHENTICATED");
      }
      if (request.projectRoot !== undefined) {
        try {
          if (typeof request.projectRoot !== "string" || !isAbsolute(request.projectRoot)
            || await realpath(request.projectRoot) !== projectRoot) {
            throw new Error("Project mismatch");
          }
        } catch {
          // Missing paths and mismatched roots are the same denied scope to the caller.
          throw new A2AServerScopeError("PROJECT_SCOPE_DENIED");
        }
      }
      if (request.skillIds !== undefined && (!Array.isArray(request.skillIds)
        || request.skillIds.some(skill => typeof skill !== "string" || !allowedSkills.has(skill)))) {
        throw new A2AServerScopeError("SKILL_SCOPE_DENIED");
      }
    },
  });
}
