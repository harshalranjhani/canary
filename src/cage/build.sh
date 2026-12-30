# One try at building the Cage for a repository: puts it in work/, installs it and runs its tests.
# Later steps are skipped once one fails, so the last *-exit file says how far it got.
mkdir -p "$HOME/work" && cd "$HOME/work" || exit 1
base64 -d "$HOME/repository.b64" | tar xz || exit 1
rm "$HOME/repository.b64"
# Tells the repository's own files from what installing it adds (see place.sh).
git init -q . && git add -Af . &&
  git -c user.name=Canary -c user.email=canary@localhost commit -qm "Start" || exit 1

# try_command <name> <seconds> <command>
try_command() {
  timeout -k 10 "$2" sh -c "$3" </dev/null >"$HOME/output" 2>&1
  status=$?
  echo $status >"$OUT/$1-exit"
  tail -c 20000 "$HOME/output" >"$OUT/$1-output"
  rm "$HOME/output"
  return $status
}

# Compiled copies of today's code would give the agent a look at the fixes.
export PYTHONDONTWRITEBYTECODE=1
prepare_database >"$OUT/database-log" 2>&1 || { echo failed >"$OUT/database-error"; exit 1; }
try_command install "$INSTALL_SECONDS" "$INSTALL" && try_command test "$TESTS_SECONDS" "$TEST"
worked=$?
# Asked only now, in case the install changed it.
claude --version >"$OUT/agent-version" 2>&1
[ $worked = 0 ] || exit 0

# A command that still passes when every test file is nonsense wasn't running the tests.
while IFS= read -r file; do echo ')]} broken by Canary on purpose' >"$file"; done <"$HOME/test-files"
try_command broken "$TESTS_SECONDS" "$TEST"
rm "$HOME/test-files"
git checkout -q -- .
