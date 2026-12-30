# Checks what the agent left, once the commit's own tests and the older ones are in place.
# A command that runs out of time exits 124, which is a failure like any other.
cd "$HOME/work" || exit 1
if [ -f "$HOME/tests.b64" ]; then
  # The agent may have put a file or a link where a folder of tests has to go.
  tr '\0' '\n' <"$HOME/test-files" | while IFS= read -r path; do
    while [ "$path" != "${path%/*}" ]; do
      path=${path%/*}
      if [ -L "$path" ] || [ ! -d "$path" ]; then rm -rf -- "$path"; fi
    done
  done
  xargs -0 rm -rf -- <"$HOME/test-files"
  base64 -d "$HOME/tests.b64" | tar xzm || exit 1
  rm "$HOME/tests.b64" "$HOME/test-files"
fi
prepare_database >"$OUT/database-log" 2>&1 || { echo failed >"$OUT/database-error"; exit 1; }
timeout -k 10 "$TESTS_SECONDS" sh -c "$TARGET_CHECK" </dev/null >"$OUT/target-output" 2>&1
echo $? >"$OUT/target-exit"
[ -n "$BEFORE_CHECK" ] || exit 0
timeout -k 10 "$TESTS_SECONDS" sh -c "$BEFORE_CHECK" </dev/null >"$OUT/before-output" 2>&1
echo $? >"$OUT/before-exit"
