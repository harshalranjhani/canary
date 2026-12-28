# Checks what the agent left. The commit's own tests and the older ones are already in place.
# A command that runs out of time exits 124, which is a failure like any other.
cd "$HOME/work" || exit 1
timeout -k 10 "$TESTS_SECONDS" sh -c "$TARGET_CHECK" </dev/null >"$OUT/target-output" 2>&1
echo $? >"$OUT/target-exit"
timeout -k 10 "$TESTS_SECONDS" sh -c "$BEFORE_CHECK" </dev/null >"$OUT/before-output" 2>&1
echo $? >"$OUT/before-exit"
