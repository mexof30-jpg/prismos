#!/bin/sh
# Builds prismos.iso. Run as root on Debian 13, or anywhere with Docker:
#   docker run --rm --privileged -v "$PWD:/src" -w /src debian:trixie ./build.sh
set -eu
[ "$(id -u)" = 0 ] || { echo "run as root (or use the docker command above)" >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y live-build
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d /var/tmp/prismos.XXXXXX)   # build inside the container: mounted folders often forbid device nodes
cd "$work"
lb config --distribution trixie --archive-areas "main contrib non-free-firmware" \
  --binary-images iso-hybrid --iso-volume PrismOS --debian-installer none \
  --bootappend-live "boot=live components quiet splash hostname=prismos username=user"
cp -a "$here/config/." config/
chmod +x config/hooks/normal/*.hook.chroot config/includes.chroot/usr/local/bin/prism-shell   # web uploads lose this
lb build
cp ./*.hybrid.iso "$here/prismos.iso"
echo "Done: $here/prismos.iso"
