#!/bin/sh
# Docker only applies the image's ownership to a volume it creates empty; a
# volume that already holds videos stays root-owned, so the unprivileged server
# could not write new uploads. Fix ownership here (as root) and drop privileges.
set -e
if [ "$(id -u)" = "0" ]; then
    chown -R appuser:appuser /app/videos 2>/dev/null || true
    exec setpriv --reuid=10001 --regid=10001 --init-groups "$@"
fi
exec "$@"
