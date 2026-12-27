#!/bin/bash
# pl.sh <long W> <short W>: CPU power limits until reboot
M=/sys/class/powercap/intel-rapl-mmio:0; for d in $M /sys/class/powercap/intel-rapl:0; do
[ $d = $M ] && { echo $(($1*1000000)) | sudo tee $d/constraint_0_power_limit_uw; echo $(($2*1000000)) | sudo tee $d/constraint_1_power_limit_uw; }; done >/dev/null
