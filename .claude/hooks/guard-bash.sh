#!/usr/bin/env bash
# PreToolUse hook for Bash. Blocks what permission patterns can't express:
#   1. Any command that touches a .env file (cat, grep, cp, source, --env-file...),
#      except .env.example. Read() deny rules only cover the Read tool, not the shell.
#   2. `git push` while the current branch is main (a bare push has no "main" in it).
# Exits 0 with a JSON "deny" decision to block; exits 0 silently to let the
# normal permission rules decide.
set -euo pipefail

cmd=$(jq -r '.tool_input.command // ""')

deny() {
  jq -n --arg reason "$1" '{
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: $reason
    }
  }'
  exit 0
}

# 1. .env access. Drop the allowed .env.example mentions, then look for any .env token.
stripped=${cmd//.env.example/}
if printf '%s' "$stripped" | grep -Eq '(^|[^A-Za-z0-9_])\.env([^A-Za-z0-9_]|$)|\.env\.[A-Za-z]'; then
  deny "Blocked: this command touches a .env file, which holds production secrets. Ask the user to run it themselves with ! if it's needed."
fi

# 2. git push from main.
if printf '%s' "$cmd" | grep -Eq '(^|[;&|[:space:]])git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+push([[:space:]]|$)'; then
  dir=${CLAUDE_PROJECT_DIR:-.}
  branch=$(git -C "$dir" rev-parse --abbrev-ref HEAD 2>/dev/null || echo "")
  if [ "$branch" = "main" ]; then
    deny "Blocked: the current branch is main, which deploys to production. Push from a feature branch and open a PR."
  fi
fi

exit 0
