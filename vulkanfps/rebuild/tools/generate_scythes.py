import math, json, struct, os
from math import sin, cos, pi, sqrt
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "assets"
OUT.mkdir(parents=True, exist_ok=True)

MATERIALS = [
    {"name":"Obsidian Ceramic","pbrMetallicRoughness":{"baseColorFactor":[0.055,0.074,0.091,1],"metallicFactor":0.88,"roughnessFactor":0.28},"emissiveFactor":[0.006,0.012,0.018]},
    {"name":"Molten Core","pbrMetallicRoughness":{"baseColorFactor":[0.9,0.12,0.018,1],"metallicFactor":0.38,"roughnessFactor":0.24},"emissiveFactor":[1.0,0.105,0.012]},
    {"name":"Forged Titanium","pbrMetallicRoughness":{"baseColorFactor":[0.24,0.3,0.35,1],"metallicFactor":0.96,"roughnessFactor":0.19},"emissiveFactor":[0,0,0]},
    {"name":"Volcanic Bronze","pbrMetallicRoughness":{"baseColorFactor":[0.42,0.19,0.055,1],"metallicFactor":0.9,"roughnessFactor":0.27},"emissiveFactor":[0.025,0.007,0.001]},
    {"name":"Heat Glass","pbrMetallicRoughness":{"baseColorFactor":[0.045,0.008,0.006,1],"metallicFactor":0.18,"roughnessFactor":0.12},"emissiveFactor":[0.6,0.018,0.002]},
    {"name":"Grip Weave","pbrMetallicRoughness":{"baseColorFactor":[0.075,0.091,0.105,1],"metallicFactor":0.48,"roughnessFactor":0.46},"emissiveFactor":[0,0,0]}
]

def vadd(a,b): return (a[0]+b[0],a[1]+b[1],a[2]+b[2])
def vsub(a,b): return (a[0]-b[0],a[1]-b[1],a[2]-b[2])
def vmul(a,s): return (a[0]*s,a[1]*s,a[2]*s)
def dot(a,b): return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
def cross(a,b): return (a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0])
def norm(a):
    l=sqrt(max(1e-12,dot(a,a)))
    return (a[0]/l,a[1]/l,a[2]/l)

class Mesh:
    def __init__(self,name,material):
        self.name=name; self.material=material; self.vertices=[]; self.faces=[]
    def add(self,vertices,faces):
        base=len(self.vertices)
        self.vertices.extend([tuple(map(float,p)) for p in vertices])
        self.faces.extend([tuple(base+i for i in f) for f in faces])
    def finish(self):
        acc=[[0.0,0.0,0.0] for _ in self.vertices]
        for face in self.faces:
            if len(face)<3: continue
            a,b,c=[self.vertices[i] for i in face[:3]]
            n=cross(vsub(b,a),vsub(c,a))
            for idx in face:
                acc[idx][0]+=n[0]; acc[idx][1]+=n[1]; acc[idx][2]+=n[2]
        normals=[norm(tuple(n)) for n in acc]
        indices=[]
        for f in self.faces:
            if len(f)==3: indices.extend(f)
            elif len(f)==4:
                indices.extend((f[0],f[1],f[2],f[0],f[2],f[3]))
            else:
                for i in range(1,len(f)-1): indices.extend((f[0],f[i],f[i+1]))
        return self.vertices,normals,indices

def bezier(p0,p1,p2,p3,count=72):
    out=[]
    for i in range(count+1):
        t=i/count; u=1-t
        x=u*u*u*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t*t*t*p3[0]
        y=u*u*u*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t*t*t*p3[1]
        out.append((x,y))
    return out

def cylinder(mesh,p1,p2,r1,r2,segments=40):
    axis=norm(vsub(p2,p1))
    helper=(0,0,1) if abs(axis[2])<0.88 else (0,1,0)
    u=norm(cross(axis,helper)); w=norm(cross(axis,u))
    verts=[]
    for center,r in ((p1,r1),(p2,r2)):
        for i in range(segments):
            a=2*pi*i/segments
            p=vadd(center,vadd(vmul(u,cos(a)*r),vmul(w,sin(a)*r)))
            verts.append(p)
    faces=[]
    for i in range(segments):
        j=(i+1)%segments
        faces.append((i,j,segments+j,segments+i))
    faces.append(tuple(range(segments-1,-1,-1)))
    faces.append(tuple(range(segments,2*segments)))
    mesh.add(verts,faces)

def lathe(mesh,profile,segments=48):
    verts=[]
    for y,r in profile:
        for i in range(segments):
            a=2*pi*i/segments
            verts.append((r*cos(a),y,r*sin(a)))
    faces=[]
    for j in range(len(profile)-1):
        for i in range(segments):
            k=(i+1)%segments
            a=j*segments+i; b=j*segments+k
            faces.append((a,b,b+segments,a+segments))
    mesh.add(verts,faces)

def torus(mesh,center_y,major,minor,major_seg=48,minor_seg=10):
    verts=[]
    for i in range(major_seg):
        a=2*pi*i/major_seg
        for j in range(minor_seg):
            b=2*pi*j/minor_seg
            r=major+minor*cos(b)
            verts.append((r*cos(a),center_y+minor*sin(b),r*sin(a)))
    faces=[]
    for i in range(major_seg):
        for j in range(minor_seg):
            a=i*minor_seg+j; b=i*minor_seg+(j+1)%minor_seg
            c=((i+1)%major_seg)*minor_seg+(j+1)%minor_seg
            d=((i+1)%major_seg)*minor_seg+j
            faces.append((a,b,c,d))
    mesh.add(verts,faces)

def tube(mesh,points,radius,sides=10):
    verts=[]; frames=[]
    for i,p in enumerate(points):
        tangent=norm(vsub(points[min(i+1,len(points)-1)],points[max(0,i-1)]))
        helper=(0,0,1) if abs(tangent[2])<0.9 else (0,1,0)
        u=norm(cross(tangent,helper)); w=norm(cross(tangent,u))
        frames.append((u,w))
        r=radius*(0.65+0.35*sin(pi*i/max(1,len(points)-1))**0.5)
        for j in range(sides):
            a=2*pi*j/sides
            verts.append(vadd(p,vadd(vmul(u,r*cos(a)),vmul(w,r*sin(a)))))
    faces=[]
    for i in range(len(points)-1):
        for j in range(sides):
            a=i*sides+j; b=i*sides+(j+1)%sides
            faces.append((a,b,b+sides,a+sides))
    mesh.add(verts,faces)


def ellipsoid(mesh,center,radii,lat=16,lon=24):
    verts=[]; faces=[]
    cx,cy,cz=center; rx,ry,rz=radii
    for i in range(lat+1):
        phi=pi*i/lat
        for j in range(lon):
            theta=2*pi*j/lon
            verts.append((cx+rx*sin(phi)*cos(theta),cy+ry*cos(phi),cz+rz*sin(phi)*sin(theta)))
    for i in range(lat):
        for j in range(lon):
            a=i*lon+j; b=i*lon+(j+1)%lon
            c=(i+1)*lon+(j+1)%lon; d=(i+1)*lon+j
            faces.append((a,d,c,b))
    mesh.add(verts,faces)

def blade(mesh,edge_mesh,vein_mesh):
    outer=bezier((0.08,0.27),(0.42,0.48),(0.72,1.56),(1.62,1.48),84)
    inner=bezier((0.08,0.27),(0.82,0.32),(1.16,0.91),(1.62,1.48),84)
    front_z=0.082; back_z=-0.082
    verts=[]
    for curve,z in ((outer,front_z),(inner,front_z),(outer,back_z),(inner,back_z)):
        verts.extend([(x,y,z) for x,y in curve])
    n=len(outer); faces=[]
    # front and rear ribbon surfaces
    for i in range(n-1):
        a=i; b=i+1; c=n+i+1; d=n+i
        faces.append((a,b,c,d))
        a=2*n+i; b=3*n+i; c=3*n+i+1; d=2*n+i+1
        faces.append((a,b,c,d))
    # outer and inner side walls
    for i in range(n-1):
        faces.append((i,2*n+i,2*n+i+1,i+1))
        faces.append((n+i,n+i+1,3*n+i+1,3*n+i))
    faces.extend(((0,n,3*n,2*n),(n-1,2*n-1,4*n-1,3*n-1)))
    mesh.add(verts,faces)
    # Raised spine and cutting edge
    tube(edge_mesh,[(x,y,0.09) for x,y in outer],0.047,12)
    tube(edge_mesh,[(x,y,0.09) for x,y in inner],0.023,10)
    # Branching hot veins running inside the dark blade
    main=[]
    for i,(o,inn) in enumerate(zip(outer,inner)):
        t=i/(n-1)
        if 0.12<t<0.91:
            q=0.36+0.13*sin(t*9*pi)+0.08*sin(t*19*pi)
            main.append((o[0]*(1-q)+inn[0]*q,o[1]*(1-q)+inn[1]*q,0.105))
    tube(vein_mesh,main,0.013,8)
    for start,end in ((0.23,0.39),(0.48,0.57),(0.66,0.77)):
        branch=[]
        for i in range(10):
            t=start+(end-start)*i/9
            idx=min(n-1,int(t*(n-1)))
            o=outer[idx]; inn=inner[idx]
            q=0.44+0.03*sin(t*25)
            x=o[0]*(1-q)+inn[0]*q; y=o[1]*(1-q)+inn[1]*q
            branch.append((x+0.06*sin(i/9*pi),y+0.04*cos(i/9*pi),0.107))
        tube(vein_mesh,branch,0.008,7)

def build_scythe(side):
    meshes=[Mesh("Obsidian body",0),Mesh("Molten veins",1),Mesh("Titanium edge",2),Mesh("Bronze hardware",3),Mesh("Heat glass core",4),Mesh("Grip weave",5)]
    body,veins,edge,bronze,glass,grip=meshes
    # Tapered carbon handle and pommel
    lathe(body,[(-0.86,0.043),(-0.82,0.061),(-0.72,0.055),(-0.52,0.047),(-0.28,0.052),(0.02,0.066),(0.25,0.061),(0.34,0.074),(0.40,0.061)],48)
    lathe(grip,[(-0.68,0.054),(-0.64,0.06),(-0.50,0.057),(-0.32,0.056),(-0.17,0.057),(-0.12,0.053)],48)
    lathe(bronze,[(-0.89,0.046),(-0.86,0.069),(-0.82,0.069),(-0.79,0.047)],48)
    torus(bronze,-0.72,0.055,0.009)
    torus(bronze,-0.10,0.056,0.012)
    torus(edge,0.02,0.063,0.008)
    torus(bronze,0.29,0.064,0.014)
    torus(edge,0.37,0.067,0.009)
    # Heat chamber at the socket
    lathe(glass,[(0.28,0.073),(0.31,0.095),(0.39,0.095),(0.43,0.074)],48)
    for y in (0.31,0.40):
        torus(edge,y,0.096,0.009,48,10)
    # Floating emitter prongs
    for k in range(4):
        a=2*pi*k/4+pi/4
        x,z=0.104*cos(a),0.104*sin(a)
        cylinder(edge,(x,0.31,z),(x*1.06,0.48,z*1.06),0.012,0.006,12)
    # Scythe blade and luminous channels
    blade(body,edge,veins)
    # Spine rivets and engraved socket marks
    for i in range(7):
        t=0.15+i*0.105; idx=int(t*84)
        x,y=bezier((0.08,0.27),(0.42,0.48),(0.72,1.56),(1.62,1.48),84)[idx]
        cylinder(bronze,(x,y,0.105),(x,y,0.124),0.013,0.013,10)

    # Pyrebound gauntlet: layered palm, segmented forearm armor and articulated fingers
    ellipsoid(body,(0,-0.425,0.095),(0.148,0.165,0.091),20,28)
    ellipsoid(grip,(0,-0.690,0.060),(0.122,0.265,0.091),18,28)
    ellipsoid(bronze,(0,-0.425,0.185),(0.137,0.083,0.033),16,24)
    ellipsoid(edge,(0,-0.425,0.218),(0.073,0.039,0.014),12,20)
    # Dorsal crest and glowing magma inlay
    tube(bronze,[(-0.085,-0.50,0.202),(-0.055,-0.38,0.220),(0,-0.335,0.228),(0.055,-0.38,0.220),(0.085,-0.50,0.202)],0.012,10)
    tube(veins,[(-0.035,-0.49,0.218),(0,-0.435,0.232),(0.035,-0.38,0.218)],0.009,8)
    # Forearm plates, locking rings and knuckle ridges
    for k in range(3):
        yy=-0.58-k*0.075
        ellipsoid(bronze,(0,yy,0.126),(0.094,0.035,0.043),12,20)
        tube(edge,[(-0.072,yy,0.145),(-0.035,yy+0.012,0.166),(0,yy+0.016,0.171),(0.035,yy+0.012,0.166),(0.072,yy,0.145)],0.0065,7)
    torus(bronze,-0.80,0.074,0.013,40,10)
    torus(edge,-0.76,0.081,0.008,40,8)
    # Four finger bases curl around the grip; each fingertip is its own animated GLTF node
    finger_ys=(-0.335,-0.405,-0.475,-0.545)
    for i,fy in enumerate(finger_ys):
        fx=(i-1.5)*0.043
        cylinder(grip,(fx,fy,0.294),(fx*0.95,fy-0.004,0.178),0.029,0.024,14)
        ellipsoid(bronze,(fx*0.95,fy-0.004,0.180),(0.029,0.027,0.026),12,16)
        tip=Mesh("FingerTip "+side+" "+str(i),5)
        cylinder(tip,(0,0,0),(0,-0.006,-0.105),0.024,0.018,14)
        meshes.append(tip)
        ellipsoid(edge,(fx,fy,0.298),(0.021,0.020,0.016),10,14)
    # Opposing thumb hooks inward to close the grip
    tube(body,[(-0.115,-0.39,0.17),(-0.145,-0.405,0.12),(-0.135,-0.435,0.055),(-0.095,-0.46,0.025)],0.031,12)
    ellipsoid(bronze,(-0.112,-0.455,0.04),(0.032,0.038,0.028),12,16)
    tube(veins,[(-0.145,-0.405,0.12),(-0.134,-0.434,0.066),(-0.103,-0.454,0.036)],0.007,8)
    # side guard crescent around the tang
    tube(bronze,[(-0.12,0.30,0.015),(0.02,0.43,0.015),(0.18,0.48,0.015),(0.28,0.43,0.015),(0.30,0.35,0.015)],0.021,10)
    # Left/right mirroring is baked into geometry; this preserves normals and avoids negative-scale culling.
    if side=="R":
        for m in meshes:
            m.vertices=[(-x,y,z) for x,y,z in m.vertices]
            m.faces=[tuple(reversed(f)) for f in m.faces]
    return meshes

def quat_from_euler(x,y,z):
    cx,sx=cos(x/2),sin(x/2); cy,sy=cos(y/2),sin(y/2); cz,sz=cos(z/2),sin(z/2)
    return (sx*cy*cz-cx*sy*sz,cx*sy*cz+sx*cy*sz,cx*cy*sz-sx*sy*cz,cx*cy*cz+sx*sy*sz)

def make_glb():
    meshes_json=[]; nodes=[]; scene_children=[]; binary=bytearray(); accessors=[]; views=[]
    def add_view(data,target=None):
        while len(binary)%4: binary.append(0)
        offset=len(binary); binary.extend(data)
        view={"buffer":0,"byteOffset":offset,"byteLength":len(data)}
        if target: view["target"]=target
        views.append(view); return len(views)-1
    def add_accessor(view,component,count,typ,minv=None,maxv=None):
        a={"bufferView":view,"componentType":component,"count":count,"type":typ}
        if minv is not None:a["min"]=minv
        if maxv is not None:a["max"]=maxv
        accessors.append(a); return len(accessors)-1
    node_mesh_map=[]
    materials=MATERIALS
    pivots=[]; finger_tip_nodes=[]
    for side in ("L","R"):
        group=build_scythe(side)
        pivot_index=len(nodes)
        x=-0.30 if side=="L" else 0.30
        yaw=0.22 if side=="L" else -0.22
        nodes.append({"name":side+" Scythe Pivot","translation":[x,-0.24,-0.58],"rotation":list(quat_from_euler(-0.28,yaw,0.12 if side=="L" else -0.12)),"children":[]})
        scene_children.append(pivot_index); pivots.append(pivot_index)
        for mesh in group:
            if not mesh.vertices: continue
            verts,normals,indices=mesh.finish()
            pbytes=b"".join(struct.pack("<3f",*p) for p in verts)
            nbytes=b"".join(struct.pack("<3f",*p) for p in normals)
            maxidx=max(indices)
            icomp=5123 if maxidx<65536 else 5125
            ibytes=struct.pack("<"+"H"*len(indices),*indices) if icomp==5123 else struct.pack("<"+"I"*len(indices),*indices)
            pv=add_view(pbytes,34962); nv=add_view(nbytes,34962); iv=add_view(ibytes,34963)
            mins=[min(p[i] for p in verts) for i in range(3)]; maxs=[max(p[i] for p in verts) for i in range(3)]
            pa=add_accessor(pv,5126,len(verts),"VEC3",mins,maxs)
            na=add_accessor(nv,5126,len(normals),"VEC3")
            ia=add_accessor(iv,icomp,len(indices),"SCALAR")
            mesh_idx=len(meshes_json)
            meshes_json.append({"name":side+" "+mesh.name,"primitives":[{"attributes":{"POSITION":pa,"NORMAL":na},"indices":ia,"material":mesh.material,"mode":4}]})
            if mesh.name.startswith("FingerTip "):
                parts=mesh.name.split(" ")
                finger_index=int(parts[2])
                finger_y=(-0.335,-0.405,-0.475,-0.545)[finger_index]
                finger_x=(finger_index-1.5)*0.043
                if side=="R": finger_x=-finger_x
                ni=len(nodes)
                nodes.append({"name":mesh.name,"mesh":mesh_idx,"translation":[finger_x,finger_y,0.178]})
                finger_tip_nodes.append(ni)
            else:
                ni=len(nodes); nodes.append({"name":side+" "+mesh.name,"mesh":mesh_idx})
            nodes[pivot_index]["children"].append(ni)
            node_mesh_map.append(ni)
    # Animations use the pivot nodes; clip names are deliberately stable for client code.
    animations=[]
    def add_anim(name,times,rotations_per_pivot):
        ti=add_view(struct.pack("<"+"f"*len(times),*times))
        ta=add_accessor(ti,5126,len(times),"SCALAR",[min(times)],[max(times)])
        channels=[]; samplers=[]
        for pivot,rots in zip(pivots,rotations_per_pivot):
            rv=add_view(b"".join(struct.pack("<4f",*r) for r in rots))
            ra=add_accessor(rv,5126,len(rots),"VEC4")
            si=len(samplers); samplers.append({"input":ta,"output":ra,"interpolation":"LINEAR"})
            channels.append({"sampler":si,"target":{"node":pivot,"path":"rotation"}})
        animations.append({"name":name,"samplers":samplers,"channels":channels})
    add_anim("Idle", [0,0.7,1.4,2.1,2.8], [
        [quat_from_euler(-0.28,0.22,0.12),quat_from_euler(-0.25,0.19,0.08),quat_from_euler(-0.29,0.24,0.15),quat_from_euler(-0.26,0.20,0.10),quat_from_euler(-0.28,0.22,0.12)],
        [quat_from_euler(-0.28,-0.22,-0.12),quat_from_euler(-0.26,-0.19,-0.08),quat_from_euler(-0.30,-0.24,-0.15),quat_from_euler(-0.25,-0.20,-0.10),quat_from_euler(-0.28,-0.22,-0.12)]
    ])
    add_anim("LightCombo", [0,0.09,0.19,0.30,0.44], [
        [quat_from_euler(-0.28,0.22,0.12),quat_from_euler(-0.55,0.05,-0.38),quat_from_euler(0.62,-0.26,0.46),quat_from_euler(-0.18,0.45,0.18),quat_from_euler(-0.28,0.22,0.12)],
        [quat_from_euler(-0.28,-0.22,-0.12),quat_from_euler(0.24,-0.38,0.20),quat_from_euler(-0.52,0.40,-0.48),quat_from_euler(-0.40,-0.10,-0.16),quat_from_euler(-0.28,-0.22,-0.12)]
    ])
    add_anim("HeavyCombo", [0,0.18,0.40,0.62,0.90], [
        [quat_from_euler(-0.28,0.22,0.12),quat_from_euler(0.64,0.60,-0.55),quat_from_euler(-0.92,-0.40,0.72),quat_from_euler(-0.15,0.65,0.12),quat_from_euler(-0.28,0.22,0.12)],
        [quat_from_euler(-0.28,-0.22,-0.12),quat_from_euler(0.50,-0.60,0.48),quat_from_euler(-0.74,0.50,-0.72),quat_from_euler(-0.22,-0.58,-0.12),quat_from_euler(-0.28,-0.22,-0.12)]
    ])
    add_anim("DashStrike", [0,0.08,0.20,0.36,0.55], [
        [quat_from_euler(-0.28,0.22,0.12),quat_from_euler(-1.05,0.06,-0.35),quat_from_euler(-0.10,-0.30,0.15),quat_from_euler(-0.45,0.50,0.35),quat_from_euler(-0.28,0.22,0.12)],
        [quat_from_euler(-0.28,-0.22,-0.12),quat_from_euler(-0.92,-0.06,0.35),quat_from_euler(-0.05,0.30,-0.15),quat_from_euler(-0.42,-0.50,-0.35),quat_from_euler(-0.28,-0.22,-0.12)]
    ])

    # Finger articulation is a separate looping clip; combat clips can cross-fade with it.
    if finger_tip_nodes:
        finger_times=[0,0.22,0.48,0.74,1.0]
        fti=add_view(struct.pack("<"+"f"*len(finger_times),*finger_times))
        fta=add_accessor(fti,5126,len(finger_times),"SCALAR",[0],[1])
        channels=[]; samplers=[]
        for j,node_index in enumerate(finger_tip_nodes):
            side_phase=1 if j<4 else -1
            flex=[
                quat_from_euler(0.10*side_phase,0,0),
                quat_from_euler(0.24*side_phase,0.02*side_phase,0),
                quat_from_euler(0.33*side_phase,0,0),
                quat_from_euler(0.21*side_phase,-0.02*side_phase,0),
                quat_from_euler(0.10*side_phase,0,0)
            ]
            rv=add_view(b"".join(struct.pack("<4f",*q) for q in flex))
            ra=add_accessor(rv,5126,len(flex),"VEC4")
            si=len(samplers); samplers.append({"input":fta,"output":ra,"interpolation":"LINEAR"})
            channels.append({"sampler":si,"target":{"node":node_index,"path":"rotation"}})
        animations.append({"name":"GripFlex","samplers":samplers,"channels":channels})
    gltf={
        "asset":{"version":"2.0","generator":"VulkanFPS Original Asset Forge"},
        "scene":0,"scenes":[{"name":"VulkanFPS Pyrebound Viewmodel","nodes":scene_children}],
        "nodes":nodes,"meshes":meshes_json,"materials":materials,
        "buffers":[{"byteLength":len(binary)}],"bufferViews":views,"accessors":accessors,
        "animations":animations
    }
    js=json.dumps(gltf,separators=(",",":"),ensure_ascii=False).encode("utf-8")
    while len(js)%4: js+=b" "
    while len(binary)%4: binary.append(0)
    total=12+8+len(js)+8+len(binary)
    glb=struct.pack("<4sII",b"glTF",2,total)+struct.pack("<I4s",len(js),b"JSON")+js+struct.pack("<I4s",len(binary),b"BIN\x00")+binary
    path=OUT/"vulkan-lava-scythes.glb"
    path.write_bytes(glb)
    print("BUILT",path,"bytes",len(glb),"meshes",len(meshes_json),"nodes",len(nodes),"animations",[a["name"] for a in animations])

if __name__=="__main__":
    make_glb()
