# Loaded by Python before Orca: a log written line by line, and the silent voice in the place of the real one.
import builtins, os, sys
real = builtins.open
def lines(f, mode='r', buffering=-1, *a, **k):
    return real(f, mode, 1 if f == os.environ.get('ORCA_LOG') and 'w' in mode else buffering, *a, **k)
builtins.open = lines
if 'orca' in ' '.join(getattr(sys, 'orig_argv', [])):
    sys.path.insert(0, os.path.dirname(__file__)); import speechd
