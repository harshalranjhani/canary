# Runs the coding agent on a Task's start state. The settings are the ones proven
# in spec.md under "Items 1, 3, 4, 5 and 11".
cd "$HOME/work" || exit 1
git init -q . && git add -Af . &&
  git -c user.name=Canary -c user.email=canary@localhost commit -qm "Start" || exit 1
start=$(git rev-parse HEAD)

began=$(date +%s%N)
timeout -k 10 "$AGENT_SECONDS" claude -p "$REQUEST" --model "$ANTHROPIC_MODEL" --max-turns "$MAX_TURNS" \
  --output-format stream-json --verbose --include-partial-messages \
  --dangerously-skip-permissions --setting-sources project,local --strict-mcp-config \
  </dev/null >"$HOME/stream.jsonl" 2>"$OUT/errors"
echo $? >"$OUT/exit"
awk "BEGIN { printf \"%.1f\", ($(date +%s%N) - $began) / 1e9 }" >"$OUT/seconds"

# Every token arrives as its own event. Only the ones that carry numbers are kept.
grep -v -e '"type":"content_block_' -e '"type":"message_stop"' "$HOME/stream.jsonl" >"$OUT/stream"

git add -A
git diff --cached "$start" >"$OUT/diff"
