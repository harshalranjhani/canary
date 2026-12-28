#!/bin/sh
# Has a Perch start a Night every day at the Owner's chosen time. Run it from the Owner's machine, before
# the Perch's services start: they take the Owner's time zone from this schedule.
#   scripts/schedule-nights.sh <org> <perch> <HH:MM> <time zone>
#   scripts/schedule-nights.sh personal canary-perch 02:30 Asia/Kolkata
set -eu
org=$1 perch=$2 time=$3 zone=$4
fly=$(command -v fly || echo "$HOME/.fly/bin/fly")
case $time in [01][0-9]:[0-5][0-9] | 2[0-3]:[0-5][0-9]) ;; *) echo "Give the time as HH:MM." >&2; exit 1 ;; esac

# A schedule's zone can't be changed, so one that is there already is made again.
if "$fly" sprites automations get -o "$org" "$perch" canary-night >/dev/null 2>&1; then
  "$fly" sprites automations delete -o "$org" --yes "$perch" canary-night
fi
# The Perch answers 503 while something else is using the Cage. curl then asks again each minute, for up to
# two hours, and being open it keeps the Perch awake.
"$fly" sprites automations create -o "$org" "$perch" canary-night \
  --cron "${time#*:} ${time%:*} * * *" --timezone "$zone" --timeout 3h --exec -- \
  curl --silent --show-error --fail --data "" --retry 120 --retry-delay 60 --retry-max-time 7200 --retry-connrefused \
  "http://localhost:${OWNER_PORT:-8081}/nights"
