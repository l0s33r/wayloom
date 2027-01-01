"""Generate an Overpass-shaped replay from actual OSM nodes/ways (CI only).
No invented roads, places or coordinates. The fixture never ships with Pages.
"""
import json,sys
from pathlib import Path
import osmium
from shapely import wkb

class Export(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.elements=[]
        self.factory=osmium.geom.WKBFactory()
    def node(self,n):
        if n.location.valid() and 42.48<=n.location.lat<=42.54 and 1.48<=n.location.lon<=1.57:
            self.elements.append(dict(type="node",id=n.id,lat=n.location.lat,lon=n.location.lon,tags=dict(n.tags)))
    def way(self,w):
        if "highway" in w.tags and any(n.location.valid() and 42.48<=n.location.lat<=42.54 and 1.48<=n.location.lon<=1.57 for n in w.nodes):
            self.elements.append(dict(type="way",id=w.id,nodes=[n.ref for n in w.nodes],tags=dict(w.tags)))
    def area(self,a):
        if "name" not in a.tags: return
        try:p=wkb.loads(self.factory.create_multipolygon(a),hex=True).representative_point()
        except (RuntimeError, ValueError):return
        if not (42.48<=p.y<=42.54 and 1.48<=p.x<=1.57):return
        self.elements.append(dict(type="way" if a.from_way() else "relation",id=a.orig_id(),center=dict(lat=p.y,lon=p.x),tags=dict(a.tags)))
if __name__=="__main__":
    handler=Export()
    handler.apply_file(sys.argv[1],locations=True)
    Path(sys.argv[2]).write_text(json.dumps({"elements":handler.elements},ensure_ascii=False,separators=(",",":")))
    print("Real replay elements:",len(handler.elements))
