#!/bin/sh
# Gets KILN for the person who runs this. It asks for no password, and writes only what it names first.
# The two programs that it needs are curl and tar, which every Mac has, and Node, which KILN runs on.
# These four lines are filled in when a release is made. So this file knows its package, and the checksum comes on another way than a guess.
version=
sum=
size=
needs=
set -eu
umask 022
home_of_releases="https://github.com/batorfi/kiln/releases"
# a test plays the releases on this machine. No other place can be named, so nobody is led elsewhere by a variable
case "${KILN_RELEASES:-}" in http://127.0.0.1:*) home_of_releases="$KILN_RELEASES" ;; esac
root="$HOME/.local/share/kiln"
bin="$HOME/.local/bin"
room=""

say() { printf '%s\n' "$*"; }
stop() { printf '%s\n' "$*" >&2; exit 1; }
clean() { if [ -n "$room" ]; then rm -rf "$room"; fi; }
row() { printf '%-12s %s\n' "$1" "$2"; }
fetch() { # from, to
  case "$1" in
    https://*) curl --proto '=https' --tlsv1.2 --max-filesize 209715200 -fsSL -o "$2" "$1" ;;
    http://127.0.0.1:*) curl --proto '=http' -fsSL -o "$2" "$1" ;;
    *) return 1 ;;
  esac
}
# 22.19.0 against 22.19: each number by itself
enough() { # have, need
  awk -v a="$1" -v b="$2" 'BEGIN { n = split(b, y, "."); split(a, x, "."); for (i = 1; i <= n; i++) { if (x[i] + 0 > y[i] + 0) exit 0; if (x[i] + 0 < y[i] + 0) exit 1 } exit 0 }'
}

main() {
  file=""; other=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --file) [ $# -gt 1 ] || stop "--file needs the package, such as kiln-0.1.1.tgz"; file="$2"; shift 2 ;;
      --to) [ $# -gt 1 ] || stop "--to needs a version, such as 0.1.1"; other="${2#v}"; shift 2 ;;
      *) stop "\"$1\" is no word of this installer. It takes --file <package> and --to <version>" ;;
    esac
  done
  trap clean EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM HUP

  if [ -n "$other" ] && [ "$other" != "$version" ]; then
    case "$other" in *[!0-9a-z.-]*) stop "\"$other\" is no version of KILN" ;; esac
    room="$(mktemp -d)"
    fetch "$home_of_releases/download/v$other/install.sh" "$room/install.sh" || stop "KILN $other could not be fetched. Nothing was installed. All versions: $home_of_releases"
    if [ -n "$file" ]; then sh "$room/install.sh" --file "$file"; else sh "$room/install.sh"; fi
    return
  fi
  [ -n "$version" ] && [ -n "$sum" ] || stop "This is the installer as it lies in the source of KILN. Take the one of a release: $home_of_releases"

  system="$(uname -s)"; chip="$(uname -m)"
  # a terminal that runs translated says x86_64 on Apple silicon too
  if [ "$system" = Darwin ] && [ "$chip" != arm64 ] && [ "$(sysctl -n hw.optional.arm64 2>/dev/null || true)" = 1 ]; then chip=arm64; fi
  if [ "$system" != Darwin ] || [ "$chip" != arm64 ]; then
    [ "$system" != Darwin ] || system="a Mac"
    stop "KILN is tried on Macs with Apple silicon only. This is $system on $chip. Nothing was installed.
It may run from its source folder: github.com/batorfi/kiln#from-source"
  fi
  if [ -e "$bin/kiln" ] || [ -L "$bin/kiln" ]; then
    grep -q '^# The command of KILN\.' "$bin/kiln" 2>/dev/null || stop "$bin/kiln is there already, and it is not from KILN. Nothing was installed. Look at it, and move it away if it may go."
  fi

  if [ -n "$file" ]; then from="$file"; else from="github.com/batorfi/kiln"; fi
  say "KILN $version for this Mac, $size, from $from"
  say "  the program   ~/.local/share/kiln/$version"
  say "  the command   ~/.local/bin/kiln"
  # a terminal finds a command by its name only in the folders that it knows
  rc=""
  case ":$PATH:" in *":$bin:"*) ;; *) case "${SHELL:-/bin/zsh}" in
    */zsh) rc="${ZDOTDIR:-$HOME}/.zshrc" ;;
    */bash) rc="$HOME/.bash_profile"; for f in .bash_profile .bash_login .profile; do if [ -f "$HOME/$f" ]; then rc="$HOME/$f"; break; fi; done ;; # bash reads only the first of them
    */fish) rc="${XDG_CONFIG_HOME:-$HOME/.config}/fish/conf.d/kiln.fish" ;;
  esac ;; esac
  if [ -n "$rc" ]; then case "$rc" in "$HOME"/*) shown="~${rc#"$HOME"}" ;; *) shown="$rc" ;; esac; say "  one line      $shown, so that kiln works from every folder"; fi
  say "  Nothing else is written. No password is needed."

  # the git of macOS is only a door to Apple's tools, and opens a window when they are missing
  git="$(command -v git || true)"
  if [ "$git" = /usr/bin/git ] && ! xcode-select -p >/dev/null 2>&1; then git=""; fi
  if [ -n "$git" ]; then row "git $(git --version | awk '{ print $3 }')" "✓"; else row git "missing. Get it with:  xcode-select --install"; fi
  node="$(command -v node || true)"; have=""
  if [ -n "$node" ]; then have="$(node -p process.versions.node 2>/dev/null || true)"; fi
  if [ -z "$have" ]; then row Node "missing. KILN runs on it. Get version $needs or newer from nodejs.org"; stop "Nothing was installed. Get Node, then run the same line again."; fi
  if ! enough "$have" "$needs"; then row "Node $have" "is too old. KILN needs $needs or newer, from nodejs.org"; stop "Nothing was installed. Get a newer Node, then run the same line again."; fi
  case "$have" in 23.*|24.0.*) row "Node $have" "is one that KILN does not run on. Take 24.1 or newer, from nodejs.org"; stop "Nothing was installed. Get another Node, then run the same line again." ;; esac
  row "Node $have" "✓"
  if command -v specify >/dev/null 2>&1; then row "Spec Kit" "✓"; else row "Spec Kit" "missing. Get it with:  uv tool install specify-cli"; fi

  mkdir -p "$root"
  # what an installation left that was broken off
  for old in "$root"/.new-*; do [ -d "$old" ] || continue; kill -0 "${old##*-}" 2>/dev/null || { chmod -R u+w "$old"; rm -rf "$old"; }; done
  room="$root/.new-$$"; mkdir "$room"
  if [ -n "$file" ]; then [ -f "$file" ] || stop "There is no file $file. Nothing was installed."; package="$file"
  else package="$room/package.tgz"; fetch "$home_of_releases/download/v$version/kiln-$version.tgz" "$package" || stop "KILN $version could not be fetched. Nothing was installed. Look whether the network works, and run the same line again."; fi
  got="$(shasum -a 256 "$package" | awk '{ print $1 }')"
  if [ "$got" != "$sum" ]; then
    stop "The file is not the one that was published. Nothing was installed.
Expected $sum
     got $got
Try again later, or write to us: github.com/batorfi/kiln/issues"
  fi
  if [ -n "$file" ]; then say "It is what was published  ✓"; else say "Fetched, and it is what was published  ✓"; fi
  tar -xzf "$package" -C "$room" || stop "The package could not be unpacked. Is the disk full? Nothing was installed."
  # KILN itself does the rest, with the same steps as an update
  UV_THREADPOOL_SIZE=32 node --disable-warning=ExperimentalWarning "$room/kiln-$version/kiln/packages/cli/src/settle.ts" "$root" "$bin" "$rc"
}
# the last line, so that a file that came only in part does nothing
main "$@"
