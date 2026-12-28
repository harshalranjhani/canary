# Runs the coding agent on a Task's start state. The settings are the ones proven
# in spec.md under "Items 1, 3, 4, 5 and 11".
mkdir -p "$HOME/work" && cd "$HOME/work" || exit 1
# A Cage built for a repository has it here as it is today. Its files and history go, because the
# fix is in them; what installing it added stays, and is kept out of the diff.
: >"$HOME/installed"
if [ -d .git ]; then
  git -c core.quotePath=false ls-files --others --directory --no-empty-directory |
    sed -e 's/[][\\*?!# ]/\\&/g' -e 's|^|/|' >"$HOME/installed"
  git rm -rfq --ignore-unmatch . && rm -rf .git || exit 1
fi
cp -a "$HOME/start/." . && git init -q . || exit 1
(cd "$HOME/start" && find . \( -type f -o -type l \) -print0) >"$HOME/placed"
git add -f --pathspec-from-file="$HOME/placed" --pathspec-file-nul || exit 1
cat "$HOME/installed" >>.git/info/exclude
rm -rf "$HOME/start" "$HOME/placed" "$HOME/installed"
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

# Git can't add everything an agent may leave, such as an empty repository inside this one. That is
# still a change, so the diff must not come out empty.
git add -A || { git add -u; echo "Git couldn't read all of the agent's changes." >"$OUT/diff"; }
git diff --cached "$start" >>"$OUT/diff"
