#!/bin/bash
# studio/offline/five.sh CAP_A CAP_B [N]: N valid runs each on the same aligned window, order swapped every pair; a run the rack's silence watchdog restarted is thrown out and rerun
N=${3:-5}; one(){ local k=0; while :; do k=$((k+1)); o=$(CAP=$1 WARM=25 SECS=30 LOGS=30 WALL=200 timeout 240 node cost.mjs 2>&1); if grep -q stalled <<<"$o"; then echo "stalled $(basename $1): $(grep stalled <<<"$o")" >&2; return; fi; if ! grep -q "watchdog restart" <<<"$o"; then grep -o '"cost":[0-9.]*' <<<"$o" | cut -d: -f2; return; fi; if [ $k -ge 3 ]; then echo "watchdog every run $(basename $1): $(grep -o "watchdog restart[^\"]*" <<<"$o" | head -1)" >&2; return; fi; echo "rerun $(basename $1)" >&2; done; }
A=(); B=(); for i in $(seq $N); do if [ $((i%2)) = 1 ]; then A+=($(one $1)); B+=($(one $2)); else B+=($(one $2)); A+=($(one $1)); fi; done
med(){ printf "%s\n" "$@" | sort -n | sed -n "$(( (N+1)/2 ))p"; }
echo "A $(basename $1): ${A[*]} median $(med ${A[@]})"; echo "B $(basename $2): ${B[*]} median $(med ${B[@]})"
