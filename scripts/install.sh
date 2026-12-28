#!/bin/sh
# Installs a Canary in your own Fly.io organisation, or updates the code of one that is there already.
#
#   curl -fsSL https://raw.githubusercontent.com/harshalranjhani/canary/main/scripts/install.sh | sh
#
# It makes two Sprites: the Perch, where Canary lives, and the Cage, where runs happen. What is there
# already is left as it is, so an update touches neither the Cage nor the time of your Nights.
# To choose for yourself, set any of these before "sh":
#   CANARY_ORG     your organisation's slug (personal)
#   CANARY_NAME    what the names of the Sprites and the grants start with (canary)
#   CANARY_SOURCE  a tarball of the code to install (this repository's main branch)
#   TZ             the time zone your Nights are in, as in Asia/Kolkata (this computer's)
set -eu

org=${CANARY_ORG:-personal}
name=${CANARY_NAME:-canary}
source=${CANARY_SOURCE:-https://codeload.github.com/harshalranjhani/canary/tar.gz/refs/heads/main}
perch=$name-perch
cage=$name-cage
schedule=canary-night # the Perch looks for it by this name
empty=canary-empty    # the Cage's checkpoint with no repository in it

say() { printf '%s\n' "$*"; }
stop() { say "$*" >&2; exit 1; }

sprites() { "$fly" sprites "$@"; }
on_perch() { sprites exec -o "$org" -s "$perch" --no-stdin --no-port-forward -- "$@"; }
is_there() { say "$there" | grep -Fqx "$1"; }

# Checks everything that could stop the install halfway, before it makes anything.
check() {
  fly=$(command -v fly || command -v flyctl || true)
  [ -n "$fly" ] || [ ! -x "$HOME/.fly/bin/fly" ] || fly=$HOME/.fly/bin/fly
  [ -n "$fly" ] || stop "Canary needs the Fly CLI. Install it from https://fly.io/docs/flyctl/install/, then run this again."
  "$fly" auth whoami >/dev/null 2>&1 || stop "You aren't signed in to Fly.io. Run \"$fly auth login\", then run this again."
  there=$(sprites list -o "$org" --quiet) ||
    stop "The Sprites of \"$org\" couldn't be listed. \"$fly orgs list\" shows your organisations: set CANARY_ORG to the slug of the one to use."

  needed=0
  is_there "$perch" || needed=$((needed + 1))
  is_there "$cage" || needed=$((needed + 1))
  [ "$needed" -gt 0 ] || return 0
  # The Free plan allows 3 in all. The other plans limit only how many run at once.
  limit=$(sprites api -o "$org" /v1/organization 2>/dev/null | sed -n 's/.*"active_sprite_limit": *\([0-9]*\).*/\1/p')
  [ -n "$limit" ] || stop "Fly.io didn't say how many Sprites \"$org\" may have, so nothing was made. Try again in a minute."
  count=$(say "$there" | grep -c . || true)
  if [ "$limit" -le 3 ] && [ $((count + needed)) -gt "$limit" ]; then
    stop "Canary needs room for $needed more, but \"$org\" has $count of the $limit Sprites its plan allows. Destroy one you don't need or change the plan, then run this again. Nothing was made."
  fi
}

# An update restarts Canary, which would cut off a Night, a drill, a build or setup.
stop_if_busy() {
  is_there "$perch" || return 0
  # Nothing is under way when Canary isn't running (curl's 7), or is too old or too broken to say (22).
  # shellcheck disable=SC2016 # it is for the Perch's shell
  busy=$(on_perch sh -c 'curl -fsS -m 10 http://localhost:8081/under-way 2>/dev/null; case $? in 0 | 7 | 22) ;; *) exit 1 ;; esac') ||
    stop "Canary didn't say whether anything is under way, so it wasn't updated. Try again in a minute. If it stays stuck, \"$fly sprites services restart -o $org $perch canary\" starts it again."
  [ -z "$busy" ] || stop "$busy Run this again once that has ended, so that the update doesn't cut it off."
}

make_sprites() {
  is_there "$perch" || { say "Making the Perch, $perch"; sprites create "$perch" -o "$org" --label perch --skip-console >/dev/null; }
  is_there "$cage" || { say "Making the Cage, $cage"; sprites create "$cage" -o "$org" --label cage --skip-console >/dev/null; }
  for right in exec restore checkpoint; do
    sprites grants get -o "$org" "$name-$right" >/dev/null 2>&1 ||
      sprites grants create "$name-$right" -o "$org" --service "sprite.$right" --source-label perch --target-label cage >/dev/null
  done
}

# Puts Canary's own code on the Perch, beside what is there until it is swapped in. The hand-written Tasks are left out: a
# new Owner's Canary runs only their own.
fetch_code() {
  say "Copying Canary's code to the Perch"
  # shellcheck disable=SC2016 # it is for the Perch's shell
  on_perch sh -euc '
    cd "$HOME"
    rm -rf canary.new && mkdir -p canary.new/tasks
    curl -fsSL "$1" -o canary.tgz
    tar xzf canary.tgz -C canary.new --strip-components=1 --wildcards --no-wildcards-match-slash "*/src"
    rm canary.tgz
    test -f canary.new/src/perch/main.ts' sh "$source"
}

# A Cage that has a checkpoint is left alone, or the measurements would no longer compare. The first one is
# made here, so a Cage with none has never been used.
has_checkpoint() {
  checkpoints=$(sprites checkpoint list -o "$org" -s "$cage" --json)
  case $checkpoints in *'"id"'*) ;; *) return 1 ;; esac
}

prepare_cage() {
  if has_checkpoint; then return; fi
  say "Limiting the Cage's network to package registries, and checkpointing it"
  policy=$(on_perch cat canary.new/src/cage/network.json)
  say "$policy" | sprites network-policy set -o "$org" -s "$cage" --yes --file - >/dev/null
  on_perch sprite-env sprite checkpoint "$cage" "$empty" >/dev/null
  # sprite-env can exit 0 when it failed.
  has_checkpoint || stop "The Cage couldn't be checkpointed. Run this again to carry on from here."
}

# Where the Owner is, by this computer.
time_zone() {
  case ${TZ:-} in UTC | [A-Z]*/*) say "$TZ"; return ;; esac
  zone=$(readlink /etc/localtime 2>/dev/null | sed -n 's|.*/zoneinfo/||p')
  [ -n "$zone" ] || zone=$(cat /etc/timezone 2>/dev/null) || true
  say "${zone:-UTC}"
}

# Before the services start: they take the Owner's time zone from the schedule. A zone can't be changed in
# place, so to change it, delete the automation and run this again.
schedule_nights() {
  if sprites automations get -o "$org" "$perch" "$schedule" >/dev/null 2>&1; then return; fi
  zone=$(time_zone)
  say "Scheduling a Night at 02:30 every day, $zone time"
  # The Perch answers 503 while something else is using the Cage. curl then asks again each minute, for up
  # to two hours, and being open it keeps the Perch awake.
  sprites automations create -o "$org" "$perch" "$schedule" --cron "30 2 * * *" --timezone "$zone" --timeout 3h --exec -- \
    curl --silent --show-error --fail --data "" --retry 120 --retry-delay 60 --retry-max-time 7200 --retry-connrefused \
    http://localhost:8081/nights >/dev/null
}

start_services() {
  stop_if_busy
  say "Starting Canary"
  # shellcheck disable=SC2016 # it is for the Perch's shell
  on_perch sh -euc 'cd "$HOME"; rm -rf canary; mv canary.new canary'
  sprites services register -o "$org" "$perch" canary --env "CANARY_CAGE=$cage" --env "CANARY_CHECKPOINT=$empty" -- \
    /opt/s2-default/bin/bun /home/sprite/canary/src/perch/main.ts >/dev/null
  # Registering these again leaves the page as public or private as it is.
  sprites services register -o "$org" "$perch" http --port 8080 --needs canary >/dev/null
  sprites services register -o "$org" "$perch" owner --port 8081 --needs canary >/dev/null
  # The new code is only read by a new start.
  sprites services restart -o "$org" "$perch" canary >/dev/null
  on_perch curl -fsS -o /dev/null --retry 30 --retry-delay 1 --retry-all-errors http://localhost:8080/ 2>/dev/null ||
    stop "Canary is installed but didn't start. \"$fly sprites services logs -o $org $perch canary\" says why."
}

main() {
  check
  stop_if_busy
  make_sprites
  fetch_code
  prepare_cage
  schedule_nights
  start_services
  address=$(sprites services status -o "$org" "$perch" owner --json | sed -n 's/.*"public_url": *"\([^"]*\)".*/\1/p')
  [ -n "$address" ] || stop "Canary is running, but Fly.io didn't give its address. \"$fly sprites services list -o $org $perch\" shows it."
  say ""
  say "Your Canary is ready. Open its setup screen, signed in to Fly.io:"
  say "  $address/setup"
  say "When you connect GitHub and Deepgram there, limit them to Sprites with the label \"perch\", so that"
  say "the agent being measured can't reach them."
}

# The script may be arriving on standard input, which the commands in it must not read.
main </dev/null
