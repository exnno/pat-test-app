#!/bin/bash
# runcrawl.sh <db> <port> <who> <w> <h> [flags]
P="psql -h /tmp -p 5544 -U postgres"; $P -qc "drop database if exists $1 with (force)" 2>/dev/null; $P -qc "create database $1 template patseed"; node gate.js $1 $2 >/tmp/gate-$1.log 2>&1 & G=$!; sleep 3; node crawl.js $3 $4 $5 $2 $6 $7 > /tmp/crawl-$1.log 2>&1; kill $G; tail -2 /tmp/crawl-$1.log
