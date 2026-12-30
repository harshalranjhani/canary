# Some Node suites skip entire groups (even reporting zero tests and exit 0)
# unless given a disposable Postgres. Never inherit a database from the Owner.
unset TEST_DATABASE_URL
prepare_database() {
  [ -f package.json ] || return 0
  grep -riEq 'TEST_DATABASE_URL.*postgres|postgres.*TEST_DATABASE_URL' test tests 2>/dev/null || return 0
  pgdir=$(mktemp -d) || return 1
  # Only the repository under test needs these binaries. Keep them out of its diff.
  package="$pgdir/node_modules/@embedded-postgres/linux-x64"
  timeout 90 npm install --prefix "$pgdir" --no-audit --no-fund --ignore-scripts \
    @embedded-postgres/linux-x64@16.16.0-beta.19 || return 1
  node "$package"/scripts/*.js || return 1
  bin="$package/native/bin"
  "$bin/initdb" -D "$pgdir/data" -U postgres --no-sync --auth=trust >/dev/null || return 1
  "$bin/pg_ctl" -D "$pgdir/data" -o "-h 127.0.0.1 -p 55432 -k $pgdir -F" -l "$pgdir/log" -w start || return 1
  trap '"$bin/pg_ctl" -D "$pgdir/data" -m immediate stop >/dev/null && rm -rf "$pgdir"' EXIT
  export TEST_DATABASE_URL=postgres://postgres@127.0.0.1:55432/postgres
}
