#!/bin/sh
# In the Studio - local test build (macOS / Linux). Serves this folder at http://localhost:8714 and opens it.
cd "$(dirname "$0")"
URL=http://localhost:8714/index.html
( sleep 1; (command -v open >/dev/null && open "$URL") || (command -v xdg-open >/dev/null && xdg-open "$URL") ) &
exec python3 -m http.server 8714 --bind 127.0.0.1
