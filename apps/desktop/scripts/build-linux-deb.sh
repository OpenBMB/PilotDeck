#!/usr/bin/env bash
# Run inside the disposable Bullseye container in desktop-package-linux.yml.
set -euo pipefail
umask 022
arch="${PILOTDECK_DESKTOP_NODE_ARCH:?Missing target architecture}"
export PATH="/opt/node/bin:$PATH"
export DEBIAN_FRONTEND=noninteractive
export LANG=C.UTF-8

# Fail closed if this is accidentally invoked on the host.
[[ -d /export && -x /opt/node/bin/node && -f /.dockerenv ]]
node apps/desktop/scripts/check-linux-build-host.mjs "$arch"

# Bullseye security packages have moved to the Debian archive. Keep the
# base image's main mirror and APT signature and expiry checks intact.
sed -i 's|http://deb.debian.org/debian-security |http://archive.debian.org/debian-security |' /etc/apt/sources.list
grep -Fq 'http://archive.debian.org/debian-security bullseye-security' /etc/apt/sources.list
apt-get -o Acquire::Retries=3 -o APT::Update::Error-Mode=any update
apt-get -o Acquire::Retries=3 install -y --no-install-recommends \
  ca-certificates curl git build-essential binutils python3 python3-distutils pkg-config \
  file unzip zip xz-utils bzip2 procps libxkbcommon0 libx11-6 libxi6 libatomic1 \
  dbus-x11 desktop-file-utils x11-utils xauth xvfb fonts-dejavu-core

# Match the runner's pinned Node and use its headers, without downloading
# node-gyp headers or reusing a native module compiled on the Ubuntu runner.
export npm_config_nodedir=/opt/node
test -f "$npm_config_nodedir/include/node/node.h"
npm install --global --prefix /usr/local --no-fund --no-audit "$(node -p "require('./package.json').packageManager")"
pnpm install --frozen-lockfile
pnpm --filter pilotdeck-desktop run "dist:linux:$arch"

out=apps/desktop/dist-electron
version="$(node -p "require('./apps/desktop/package.json').version")"
deb="./$out/PilotDeck-$version-linux-$arch.deb"
feed="$out/latest-linux.yml"
if [[ "$arch" == arm64 ]]; then feed="$out/latest-linux-arm64.yml"; fi

# Exercise the actual installer and its dependencies on the oldest libc.
# The same files are subsequently installed and desktop-tested on Ubuntu.
apt-get -o Acquire::Retries=3 install -y --no-install-recommends "$deb"
node apps/desktop/scripts/verify-linux-abi.mjs /opt/PilotDeck "$arch"
/opt/PilotDeck/resources/node/bin/node apps/desktop/scripts/verify-linux-package.cjs "$arch"
node apps/desktop/scripts/verify-python-runtime.cjs /opt/PilotDeck/resources/python-runtime
bash apps/desktop/scripts/run-linux-display-smoke.sh x11
install -m 0644 "$deb" "$feed" /export/
