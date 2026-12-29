#!/bin/sh
# Builds glasswave.iso. Run as root on Debian 13, or anywhere with Docker:
#   docker run --rm --privileged -v "$PWD:/src" -w /src debian:trixie ./build.sh
set -eu
[ "$(id -u)" = 0 ] || { echo "run as root (or use the docker command above)" >&2; exit 1; }
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y live-build
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d /var/tmp/glasswave.XXXXXX)   # build inside the container: mounted folders often forbid device nodes
cd "$work"
lb config --distribution trixie --archive-areas "main contrib non-free-firmware" \
  --binary-images iso-hybrid --iso-volume GlasswaveOS --debian-installer none \
  --bootappend-live "boot=live components quiet splash hostname=glasswave username=user"
cp -a "$here/config/." config/
chmod +x config/hooks/normal/*.hook.chroot config/includes.chroot/usr/local/bin/glasswave-shell   # web uploads lose this
lb build
cp ./*.hybrid.iso "$here/glasswave.iso"
echo "Done: $here/glasswave.iso"
