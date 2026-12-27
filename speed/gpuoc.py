"""gpuoc.py <core MHz offset> <mem MHz offset>  (NVML, until reboot)"""
import ctypes as C,sys
n=C.CDLL("libnvidia-ml.so.1"); n.nvmlInit_v2(); h=C.c_void_p(); n.nvmlDeviceGetHandleByIndex_v2(0,C.byref(h))
r=(n.nvmlDeviceSetGpcClkVfOffset(h,C.c_int(int(sys.argv[1]))),n.nvmlDeviceSetMemClkVfOffset(h,C.c_int(int(sys.argv[2]))))
g,m=C.c_uint(),C.c_uint(); n.nvmlDeviceGetClockInfo(h,0,C.byref(g)); n.nvmlDeviceGetClockInfo(h,2,C.byref(m)); print("rc",r,"clocks",g.value,m.value,file=sys.stderr)
