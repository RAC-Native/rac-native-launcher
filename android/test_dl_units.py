"""Small synthetic translation units for the Android Deadlocked installer."""
import ctypes
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

from sdl_install import compile_deadlocked, deadlocked_parts


class DeadlockedUnitsTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.source = self.root/'boot.cpp'
        (self.root/'types.h').write_text('using TrRet = int;')
        self.source.write_text("""#include "types.h"
namespace dl {
static TrRet first(int x);  // call target
static TrRet second(int x);
extern "C" int entry(int x) { return first(x); }
static TrRet first(int x) {
    return second(x)+4;
}
static TrRet second(int x) {
    return x*3;
}
static const auto registered = &first;
}  // namespace dl
""")

    def test_definitions_and_registration_occur_once(self):
        chunks = list(deadlocked_parts(self.source,budget=1))
        self.assertEqual(len(chunks),2)
        for part in chunks:
            self.assertIn('TrRet first(int x);',part)
            self.assertIn('TrRet second(int x);',part)
        all_parts = ''.join(chunks)
        for text in ['int entry(', 'int x) {\n    return second', 'registered =']:
            self.assertEqual(all_parts.count(text),1)

    def test_unsupported_format(self):
        self.source.write_text('namespace dl { }')
        with self.assertRaises(ValueError):
            list(deadlocked_parts(self.source))

    @unittest.skipUnless(shutil.which('clang++') and shutil.which('ld.lld'),'needs clang and lld')
    def test_compile_and_link(self):
        from unittest.mock import patch
        obj = self.root/'combined.o'
        with patch('sdl_install.deadlocked_parts',side_effect=lambda p: deadlocked_parts(p,budget=1)):
            compile_deadlocked(self.source,['clang++','-O1','-fPIC'],'ld.lld',obj)
        lib = self.root/'sample.so'
        subprocess.run(['clang++','-shared',obj,'-o',lib],check=True)
        self.assertEqual(ctypes.CDLL(str(lib)).entry(7),25)
        self.assertEqual(list(self.root.glob('**/part*.cpp')),[])
