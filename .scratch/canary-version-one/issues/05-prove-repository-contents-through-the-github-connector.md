# 05: Prove repository contents through the GitHub connector

**What to build:** From a real Perch, fetch what a Task needs from one of the Owner's repositories through the GitHub connector: the list of recent commits with the files each changed, the tree at a commit's parent, and the commit's patch. Find out whether the tarball redirect works or the tree must be read through the API.

**Blocked by:** 01 (Connect the connectors)

**Status:** done

Proven on 28 December 2026. The findings are in spec.md under "Item 6: repository contents through the GitHub connector". The tarball redirect works, but a tarball can leave files out, so it is checked against git's tree hash and the API is the fallback.

The hand-over to the Cage uses no GitHub. The Cage in this proof could still reach the GitHub connector, because it is open to every Sprite until the Owner limits it; ticket 04 carries that.

Linked text was read for a commit with a pull request, and for an issue by its number. No commit that closes an issue was found to try.

- [x] Recent commits and the files each changed are listed for a private repository
- [x] The full tree at a commit's parent is obtained, by tarball or through the API, and which one worked is recorded
- [x] A commit's patch is obtained
- [x] Linked issue or pull request text for a commit is obtained where one exists
- [x] A way to hand the tree to the Cage without giving the Cage GitHub is shown working
- [x] spec.md's item 6 is marked proven or failed, with the findings and the date
