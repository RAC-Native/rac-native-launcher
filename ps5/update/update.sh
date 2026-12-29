#!/bin/bash
# The PS5 app brought to the newest stable releases (ps5/README.md, "Updating"). In ps5-update/, beside the repositories. Needs Docker.
#   ./update.sh                 everything that has something new
#   ./update.sh check           only what there is
#   ./update.sh rac2            one of launcher, rac1, rac2, rac3
#   ./update.sh --ftp <the console's address>[:port][/folder]    and sent to the console
#   ./update.sh --copied        what waits in to-copy/ was copied by hand
#   docker volume rm rac-ps5-work    the clones and the builds thrown away (made again at the next run)
#   ./update.sh --no-tests      without the fake PS5 (faster)
set -eu
here=$(cd "$(dirname "$0")" && pwd)
root=$(dirname "$here")
command -v docker >/dev/null 2>&1 || PATH=$PATH:/usr/local/bin:/Applications/Docker.app/Contents/Resources/bin
command -v docker >/dev/null 2>&1 || { echo "Serve Docker: apri Docker Desktop e riprova." >&2; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker non è in funzione: apri Docker Desktop, aspetta che sia pronto e riprova." >&2; exit 1; }
image=rac-ps5-update:$(cksum <"$here/Dockerfile" | cut -d' ' -f1)
if ! docker image inspect "$image" >/dev/null 2>&1; then
    echo "Preparo la macchina Linux (solo la prima volta, qualche minuto)"
    docker build -q -t "$image" - <"$here/Dockerfile" >/dev/null
fi
awake=
command -v caffeinate >/dev/null 2>&1 && awake="caffeinate -i"
exec $awake docker run --rm --init --ulimit nofile=65536 -v "$root:/rac-native" -v rac-ps5-work:/rac-native/ps5-update/work -e "JOBS=${JOBS:-}" "$image" python3 /rac-native/ps5-update/update.py --root /rac-native "$@"
