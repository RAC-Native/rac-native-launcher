import unittest
from unittest.mock import patch
import sample_device as device


class SampleTest(unittest.TestCase):
    def test_presentation_times(self):
        history = '16666667\n0 0 0\n1 12 4\n2 8 4\n3 12 4\n4 9223372036854775807 4'
        self.assertEqual(device.presentation_times(history), [8,12])

    def test_lost_focus(self):
        with patch.object(device,'read',return_value='mCurrentFocus=other') as read:
            self.assertIsNone(device.sample())
            read.assert_called_once()

    def test_surface(self):
        values = ['mCurrentFocus=Window{1 u0 '+device.PACKAGE+'/it.racnative.launcher.SdlGame}',
                  ' TOTAL PSS: 10020', '  temperature: 252', 'Thermal Status: 0',
                  'SurfaceView launcher.SdlGame BLAST', '1 100000000 4\n1 150000000 4']
        with patch.object(device,'read',side_effect=values) as read:
            sample = device.sample()
        self.assertEqual(read.call_args_list[1].args[-1],device.PACKAGE+':sdl')
        self.assertEqual(sample['present_hz'],20)
        self.assertEqual(sample['max_gap_ms'],50)
        self.assertEqual(sample['battery_c'],25.2)
        self.assertEqual(sample['pss_kib'],10020)
