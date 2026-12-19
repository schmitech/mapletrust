#!/bin/sh
set -eu
python -m app.cli wait-db
python -m app.cli migrate
if [ "${AUTO_SEED:-true}" = "true" ]; then
  python -m app.cli seed --if-empty
fi
exec python -m app.server
