# Checks what the agent left. The commit's own tests are already in place.
cd "$HOME/work" || exit 1
sh -c "$TARGET_CHECK" </dev/null >"$OUT/target-output" 2>&1
echo $? >"$OUT/target-exit"
sh -c "$BEFORE_CHECK" </dev/null >"$OUT/before-output" 2>&1
echo $? >"$OUT/before-exit"
