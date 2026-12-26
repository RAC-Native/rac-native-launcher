"""One isolated --setup invocation per process, as on desktop."""
import ctypes as c
import sys
iso, step = sys.argv[1:]
args = ['rac1-native','--setup','--iso',iso]
args += [step] if step.startswith('--') else ['--step',step,'--force']
run = c.CDLL('./game.so').rac_setup
run.argtypes = [c.c_int,c.POINTER(c.c_char_p)]
run.restype = c.c_int
argv = (c.c_char_p*(len(args)+1))(*(s.encode() for s in args))
sys.exit(run(len(args),argv))
