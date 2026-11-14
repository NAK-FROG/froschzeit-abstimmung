#!/bin/zsh
# Doppelklick startet die Abstimmung und oeffnet die Leitungsseite.
cd "$(dirname "$0")"
( sleep 1; open "http://localhost:8080/admin.html" ) &
node server.mjs
