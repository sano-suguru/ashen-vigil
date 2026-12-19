"""python3 -B tools/trailer/test_compose.py で、編集の途中に同じ版をもう一度編集する。"""
import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

from PIL import Image

import compose


class ComposeTest(unittest.TestCase):
    def test_overlapping_edits(self):
        with tempfile.TemporaryDirectory() as root:
            here = Path(root) / 'tools' / 'trailer'
            out = here / 'out'
            frames = out / 'frames' / 'title'
            frames.mkdir(parents=True)
            Image.new('RGB', (8, 8)).save(frames / '0000.png')
            edits = {'x': {'clips': [{'shot': 'title', 'in': 0, 'dur': 1 / 30}]}}
            (here / 'edits.json').write_text(json.dumps(edits))
            wavs, movies = [], []

            def score(args, **kwargs):
                wavs.append(Path(args[-1]))
                wavs[-1].write_bytes(b'score')

            def encode(args, **kwargs):
                movie = Path(args[-1])
                movies.append(movie)
                self.assertIn(str(wavs[-1]), args)
                if len(movies) == 1:
                    # 先の出力を開いたまま二件目を最後まで通し、同じファイルを取り合わないか確かめる。
                    movie.touch()
                    compose.main('x')
                    self.assertNotEqual(*movies)
                    self.assertNotEqual(*wavs)
                    self.assertTrue(movie.exists())
                movie.write_bytes(b'complete')
                encoder = MagicMock(stdin=io.BytesIO(), returncode=0)
                encoder.wait.return_value = 0
                encoder.__enter__.return_value = encoder
                return encoder

            with (patch.multiple(compose, HERE=here, OUT=out, W=8, H=8, _cache={}),
                  patch.object(compose.subprocess, 'run', score),
                  patch.object(compose.subprocess, 'Popen', encode)):
                compose.main('x')
            self.assertEqual((out / 'lychgate-trailer-x.mp4').read_bytes(), b'complete')
            self.assertEqual((out / 'score-x.wav').read_bytes(), b'score')
            self.assertFalse(any(p.exists() for p in movies + wavs))


if __name__ == '__main__':
    unittest.main()
