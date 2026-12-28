# Puts a Task's start state in place as a repository with one commit in it, and nothing older.
# Files get the present time (tar's m), or make would take what it compiled earlier to be newer.
if [ -f "$HOME/start.b64" ]; then
  mkdir "$HOME/start" && base64 -d "$HOME/start.b64" | tar xzm -C "$HOME/start" || exit 1
  rm "$HOME/start.b64"
fi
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
