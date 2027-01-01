import gzip,json,tempfile,unittest
from pathlib import Path
from unittest.mock import patch
from scripts.build_world_pack import bounds
from app import world

class WorldTests(unittest.TestCase):
    def test_local_area_bounded(self):
        w,s,e,n=bounds(35.68,139.76)
        self.assertLess(e-w,0.12);self.assertLess(n-s,0.1)
        self.assertEqual(bounds(0,179.999)[2],180)
        with self.assertRaises(ValueError):bounds(90,0)
    def test_world_catalog_identity(self):
        with tempfile.TemporaryDirectory() as d:
            dist=Path(d);(dist/"world").mkdir()
            (dist/"world/index.json").write_text(json.dumps({"countries":[["JP","Japan",1]]}))
            with gzip.open(dist/"world/JP.json.gz","wt",encoding="utf-8") as f:
                json.dump([[1850147,"Tokyo","Tokyo","Токио",35.6895,139.6917,"Asia/Tokyo",8336599,"40"]],f)
            with patch.object(world,"DIST",dist):
                tokyo=world.city_from_catalog("JP",1850147)
        self.assertEqual(tokyo["id"],"g-jp-1850147")
        self.assertEqual(tokyo["timezone"],"Asia/Tokyo")
        self.assertAlmostEqual(tokyo["center"][0],35.69,places=1)
    def test_pack_prune_and_cache(self):
        with tempfile.TemporaryDirectory() as d, patch.object(world,"CACHE",Path(d)), patch.object(world,"MAX_PACKS",1):
            a=Path(d)/"g-jp-1";b=Path(d)/"g-jp-2"
            for p in (a,b):
                p.mkdir();(p/"city.json.gz").write_bytes(b"x");(p/"base.pmtiles").write_bytes(b"y")
                (p/"meta.json").write_text(json.dumps({"map_file":"base.pmtiles"}))
            self.assertIsNotNone(world.cached(b));world.prune(b)
            self.assertTrue(b.exists());self.assertFalse(a.exists())
if __name__=="__main__":unittest.main()
