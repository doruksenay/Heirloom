#!/bin/bash
# process.sh <identity-id> <prefix> <ages csv>: cut out, colour-balance and export one identity.
# Sources: $SRC/<prefix>/<prefix>-<age>.webp (1024px renders); cut-outs go to $OUT/<prefix>/.
set -e
id=$1; p=$2; ages=$3
K=${SRC:-/mnt/project-files/portraits/pool/kaynak}/$p; O=${OUT:-/mnt/project-files/portraits/pool}/$p; mkdir -p $O
args=(); for a in ${ages//,/ }; do args+=($K/$p-$a.webp $O/$p-$a.webp); done
S=$(cd "$(dirname "$0")" && pwd)
python3 $S/cutout.py "${args[@]}"
python3 $S/balance.py $(for a in ${ages//,/ }; do echo $O/$p-$a.webp; done)
python3 $S/export.py $id $O $p $ages
# a re-cut identity needs fresh engine masks: drop the old ones so layers.py rebuilds them
rm -f $S/../../src/ui/portraits/masks/$id-*.webp
