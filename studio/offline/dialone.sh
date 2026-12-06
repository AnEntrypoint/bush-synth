#!/bin/bash
m=$1; d=$2; v=$3; tag="$m--$d"; cd /workspace/world/studio/offline
node dialcap.mjs $m $d "$v" /tmp/dial/$tag.json > /tmp/dial/$tag.meta 2>&1 || exit 0
grep -q skip /tmp/dial/$tag.meta && exit 0
CAP=/tmp/dial/$tag.json SECS=12 OUT=/tmp/dial/$tag.f32 timeout 200 node rendersec.mjs > /tmp/dial/$tag.log 2>&1
