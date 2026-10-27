#!/usr/bin/env bash
set -euo pipefail

PILOT_HOME="${PILOT_HOME:-/root/.pilotdeck}"
CONFIG_FILE="$PILOT_HOME/pilotdeck.yaml"

yaml_scalar() {
  printf '%s' "$1" | node -e 'process.stdout.write(JSON.stringify(require("node:fs").readFileSync(0, "utf8")))'
}

mkdir -p \
  "$PILOT_HOME/projects" \
  "$PILOT_HOME/router" \
  "$PILOT_HOME/skills" \
  "$PILOT_HOME/plugins" \
  "$PILOT_HOME/memory"

if [ -d "$CONFIG_FILE" ]; then
  echo "[pilotdeck-docker] ERROR: $CONFIG_FILE is a directory, not a config file." >&2
  echo "[pilotdeck-docker] If you intended to mount a YAML config, create the host file first or remove the bind mount and use PILOTDECK_* env vars." >&2
  exit 1
fi

# ── Generate config from env vars if no config file is mounted ────────
if [ ! -f "$CONFIG_FILE" ]; then
  MODEL="${PILOTDECK_MODEL:-openrouter/deepseek/deepseek-v4-flash}"
  LIGHT_MODEL="${PILOTDECK_LIGHT_MODEL:-openrouter/qwen/qwen3-8b}"
  API_KEY="${PILOTDECK_API_KEY:-}"
  API_URL="${PILOTDECK_API_URL:-https://openrouter.ai/api/v1}"

  # Derive provider name from model string (e.g. "openrouter/deepseek/deepseek-v4-flash" -> "openrouter")
  PROVIDER="${MODEL%%/*}"
  LIGHT_PROVIDER="${LIGHT_MODEL%%/*}"
  # Model ID is everything after the first slash
  MODEL_ID="${MODEL#*/}"
  LIGHT_MODEL_ID="${LIGHT_MODEL#*/}"

  if [ -z "$API_KEY" ]; then
    echo "[pilotdeck-docker] No model credential supplied; starting the Web UI for onboarding."
  else

  MODEL_YAML="$(yaml_scalar "$MODEL")"
  LIGHT_MODEL_YAML="$(yaml_scalar "$LIGHT_MODEL")"
  PROVIDER_YAML="$(yaml_scalar "$PROVIDER")"
  LIGHT_PROVIDER_YAML="$(yaml_scalar "$LIGHT_PROVIDER")"
  MODEL_ID_YAML="$(yaml_scalar "$MODEL_ID")"
  LIGHT_MODEL_ID_YAML="$(yaml_scalar "$LIGHT_MODEL_ID")"
  API_URL_YAML="$(yaml_scalar "$API_URL")"
  API_KEY_YAML="$(yaml_scalar "$API_KEY")"
  GENERATED_CONFIG_FILE="$(mktemp "$PILOT_HOME/.pilotdeck.yaml.XXXXXX")"
  trap 'rm -f -- "$GENERATED_CONFIG_FILE"' EXIT

  # Router section shared by both same-provider and cross-provider branches
  ROUTER_SECTION="router:
  scenarios:
    default: ${MODEL_YAML}
  fallback:
    default:
      - ${MODEL_YAML}
  zeroUsageRetry:
    enabled: true
    maxAttempts: 2
  tokenSaver:
    enabled: true
    judge: ${LIGHT_MODEL_YAML}
    defaultTier: medium
    judgeTimeoutMs: 15000
    tiers:
      simple:
        model: ${LIGHT_MODEL_YAML}
        description: \"Simple greetings, confirmations, single-step Q&A, trivial file writes, remembering rules\"
      medium:
        model: ${LIGHT_MODEL_YAML}
        description: \"Single tool call, short text generation, 1-2 file read/write, code generation\"
      complex:
        model: ${MODEL_YAML}
        description: \"Needs sub-agent orchestration: parallel workstreams, delegation to specialized agents\"
      reasoning:
        model: ${MODEL_YAML}
        description: \"Deep single-agent work: multi-file operations, data analysis, multi-step workflows, web research, structured reports from many sources\"
    rules:
      - \"complex is ONLY for tasks that need sub-agent orchestration or parallel delegation — do NOT use it for single-agent multi-step work\"
      - \"Multi-file operations, data analysis, and multi-step workflows without orchestration should be reasoning\"
      - \"Simple file creation (1-2 files) or single code generation is medium\"
      - \"Trivial greetings, confirmations, remembering rules, or reading one file and answering a short question is simple\"
  autoOrchestrate:
    enabled: true
    triggerTiers:
      - complex
    slimSystemPrompt: true
    allowedTools:
      - agent
      - read_file
      - grep
      - glob
      - read_skill
  stats:
    enabled: true"

  if [ "$PROVIDER" = "$LIGHT_PROVIDER" ]; then
    # Same provider for both models
    LIGHT_MODEL_SECTION=""
    if [ "$MODEL_ID" != "$LIGHT_MODEL_ID" ]; then
      LIGHT_MODEL_SECTION="
        ${LIGHT_MODEL_ID_YAML}:
          capabilities:
            maxOutputTokens: 16384"
    fi
    cat > "$GENERATED_CONFIG_FILE" <<YAML
schemaVersion: 1
agent:
  model: ${MODEL_YAML}
model:
  providers:
    ${PROVIDER_YAML}:
      protocol: openai
      url: ${API_URL_YAML}
      apiKey: ${API_KEY_YAML}
      models:
        ${MODEL_ID_YAML}:
          capabilities:
            maxOutputTokens: 32768${LIGHT_MODEL_SECTION}
cron:
  enabled: true
${ROUTER_SECTION}
YAML
  else
    # Different providers — declare both
    LIGHT_API_URL="${PILOTDECK_LIGHT_API_URL:-${API_URL}}"
    LIGHT_API_KEY="${PILOTDECK_LIGHT_API_KEY:-${API_KEY}}"
    LIGHT_API_URL_YAML="$(yaml_scalar "$LIGHT_API_URL")"
    LIGHT_API_KEY_YAML="$(yaml_scalar "$LIGHT_API_KEY")"
    cat > "$GENERATED_CONFIG_FILE" <<YAML
schemaVersion: 1
agent:
  model: ${MODEL_YAML}
model:
  providers:
    ${PROVIDER_YAML}:
      protocol: openai
      url: ${API_URL_YAML}
      apiKey: ${API_KEY_YAML}
      models:
        ${MODEL_ID_YAML}:
          capabilities:
            maxOutputTokens: 32768
    ${LIGHT_PROVIDER_YAML}:
      protocol: openai
      url: ${LIGHT_API_URL_YAML}
      apiKey: ${LIGHT_API_KEY_YAML}
      models:
        ${LIGHT_MODEL_ID_YAML}:
          capabilities:
            maxOutputTokens: 16384
cron:
  enabled: true
${ROUTER_SECTION}
YAML
  fi

  if ln "$GENERATED_CONFIG_FILE" "$CONFIG_FILE" 2>/dev/null; then
    echo "[pilotdeck-docker] Generated config at $CONFIG_FILE (provider=$PROVIDER, model=$MODEL, light=$LIGHT_MODEL)"
  elif [ -f "$CONFIG_FILE" ]; then
    echo "[pilotdeck-docker] Existing config retained after concurrent generation."
  else
    echo "[pilotdeck-docker] Cannot publish generated config at $CONFIG_FILE." >&2
    exit 1
  fi
  rm -f -- "$GENERATED_CONFIG_FILE"
  trap - EXIT
  fi
fi

# A product deployment can opt into the stateless StaffDeck SOP runtime while
# leaving model, tool, session and transcript ownership in PilotDeck. Existing
# hand-authored YAML remains authoritative and must already contain modules.
if [ -n "${PILOTDECK_STAFFDECK_SOP_ENDPOINT:-}" ]; then
  if [ -z "${PILOTDECK_STAFFDECK_SOP_DEFINITIONS_PATH:-}" ] || [ -z "${PILOTDECK_STAFFDECK_SOP_DEFAULT_ID:-}" ]; then
    echo "[pilotdeck-docker] StaffDeck SOP requires PILOTDECK_STAFFDECK_SOP_DEFINITIONS_PATH and PILOTDECK_STAFFDECK_SOP_DEFAULT_ID." >&2
    exit 1
  fi
  if grep -q '^modules:' "$CONFIG_FILE"; then
    echo "[pilotdeck-docker] Existing modules config retained; StaffDeck SOP environment settings were not applied."
  elif [ -w "$CONFIG_FILE" ]; then
    SOP_TIMEOUT_JSON=""
    if [ -n "${PILOTDECK_STAFFDECK_SOP_TIMEOUT_MS:-}" ]; then
      if ! SOP_TIMEOUT_JSON="$(printf '%s' "$PILOTDECK_STAFFDECK_SOP_TIMEOUT_MS" | node -e 'const value = Number(require("node:fs").readFileSync(0, "utf8")); if (!Number.isInteger(value) || value <= 0) process.exit(1); process.stdout.write(JSON.stringify(value));')"; then
        echo "[pilotdeck-docker] StaffDeck SOP timeoutMs must be a positive integer." >&2
        exit 1
      fi
    fi
    SOP_ENDPOINT_YAML="$(yaml_scalar "$PILOTDECK_STAFFDECK_SOP_ENDPOINT")"
    SOP_DEFINITIONS_YAML="$(yaml_scalar "$PILOTDECK_STAFFDECK_SOP_DEFINITIONS_PATH")"
    SOP_ID_YAML="$(yaml_scalar "$PILOTDECK_STAFFDECK_SOP_DEFAULT_ID")"
    cat >> "$CONFIG_FILE" <<YAML
modules:
  agentLoop: { enabled: true, provider: pilotdeck }
  modelProvider: { enabled: true, provider: pilotdeck }
  tools: { enabled: true, provider: pilotdeck }
  sop:
    enabled: true
    provider: staffdeck
    endpoint: ${SOP_ENDPOINT_YAML}
    definitionsPath: ${SOP_DEFINITIONS_YAML}
    defaultSopId: ${SOP_ID_YAML}
YAML
    if [ -n "$SOP_TIMEOUT_JSON" ]; then
      printf '    timeoutMs: %s\n' "$SOP_TIMEOUT_JSON" >> "$CONFIG_FILE"
    fi
    echo "[pilotdeck-docker] Enabled StaffDeck SOP module profile."
  else
    echo "[pilotdeck-docker] Cannot add StaffDeck SOP to read-only $CONFIG_FILE; include modules.sop in the mounted YAML." >&2
    exit 1
  fi
fi

# ── Forward proxy env vars ────────────────────────────────────────────
if [ -n "${PILOTDECK_PROXY:-}" ]; then
  export http_proxy="$PILOTDECK_PROXY"
  export https_proxy="$PILOTDECK_PROXY"
  export HTTP_PROXY="$PILOTDECK_PROXY"
  export HTTPS_PROXY="$PILOTDECK_PROXY"
  echo "[pilotdeck-docker] Proxy set to $PILOTDECK_PROXY"
fi

echo "[pilotdeck-docker] Starting PilotDeck Web UI; Gateway will start after model configuration is ready..."
echo "[pilotdeck-docker] Config: $CONFIG_FILE"
echo "[pilotdeck-docker] UI will be available at http://0.0.0.0:${SERVER_PORT:-3001}"

# ── Remove stale auth token so the bridge never uses a leftover value ──
rm -f "$PILOT_HOME/server-token"

# ── Start supervised runtime ──────────────────────────────────────────
cd /app

GATEWAY_PORT="${PILOTDECK_GATEWAY_PORT:-18789}"
export PILOTDECK_GATEWAY_URL="${PILOTDECK_GATEWAY_URL:-ws://127.0.0.1:${GATEWAY_PORT}/ws}"
exec node ui/server/webRuntimeSupervisor.js start-built
