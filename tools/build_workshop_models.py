"""Build original low-poly workshop diagrams with Blender. Run with blender -b -P this file."""
import bpy, math, json
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'models'
OUT.mkdir(parents=True, exist_ok=True)
COLORS = {'silver':'#b2c1c8','edge':'#687d89','dark':'#202b37','rubber':'#121b25','green':'#4eac75','red':'#ab4240','white':'#e1e6df','board':'#25806a','blue':'#266c91','screen':'#132b3d','glow':'#9ad9da','yellow':'#eac970','wire_red':'#db655d','wire_blue':'#5e99d4','wire_yellow':'#dfbb56','metal':'#c8d0ce'}

def clear():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)

def material(name):
    m=bpy.data.materials.get(name) or bpy.data.materials.new(name)
    h=COLORS[name].lstrip('#'); m.diffuse_color=tuple(int(h[i:i+2],16)/255 for i in (0,2,4))+(1,)
    return m

def cube(name,loc,size,mat,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc); o=bpy.context.object; o.name=name; o.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(material(mat))
    if bevel:
        mod=o.modifiers.new('Soft edges','BEVEL'); mod.width=bevel; mod.segments=1
        bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier=mod.name)
    return o

def cyl(name,loc,r,depth,mat,axis='Z',verts=12):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=depth,location=loc)
    o=bpy.context.object; o.name=name; o.data.materials.append(material(mat))
    if axis=='Y': o.rotation_euler[0]=math.pi/2
    if axis=='X': o.rotation_euler[1]=math.pi/2
    return o

def rod(name,a,b,r,mat,verts=6):
    a,b=Vector(a),Vector(b); d=b-a
    o=cyl(name,(a+b)/2,r,d.length,mat,verts=verts)
    o.rotation_euler=d.to_track_quat('Z','Y').to_euler()
    return o

def wire(name,points,mat,r=.025):
    for a,b in zip(points,points[1:]): rod(name,a,b,r,mat)

def aries():
    cube('base',(0,0,.05),(2.35,1.55,.17),'dark',.035)
    for y in (-.73,.73):
        for x in (-.93,.93):
            cube('upright',(x,y,.82),(.12,.1,1.6),'silver',.015)
        for z in (.18,.75,1.54): cube('frame rail',(0,y,z),(1.95,.1,.1),'silver',.012)
        for x in (-.7,.7):
            cyl('tire',(x,y*1.09,-.03),.34,.18,'rubber','Y',16)
            cyl('wheel hub',(x,y*1.23,-.03),.19,.02,'metal','Y',12)
            for a in range(0,360,60):
                t=math.radians(a); cyl('wheel bolt',(x+.12*math.cos(t),y*1.25,-.03+.12*math.sin(t)),.025,.025,'dark','Y',6)
        # Visible dark rivet marks along rails evoke perforated metal without misleading cutouts.
        for x in (-.72,-.48,-.24,0,.24,.48,.72):
            for z in (.18,1.54): cyl('rail perforation',(x,y*1.075,z),.022,.012,'dark','Y',8)
    cube('red team plate',(.44,-.79,.75),(.9,.045,.42),'red',.015)
    # Stylised white bars rather than legible invented lettering.
    for x in (.16,.29,.42,.55,.68): cube('plate graphic',(x,-.82,.75),(.045,.012,.24),'white')
    for z in (.28,.52,.76):
        cyl('intake roller',(-1.14,0,z),.12,1.15,'green','Y',12)
        for y in (-.4,0,.4): cyl('roller band',(-1.14,y,z),.127,.045,'dark','Y',12)
    for x in (-.48,-.12,.24,.6):
        wire('elastic bands',[(x,-.55,1.28),(x+.26,-.4,1.8),(x+.5,.4,1.8),(x+.7,.55,1.28)],'yellow',.014)
    for y in (-.46,.46):
        rod('upper framework',(-.65,y,1.28),(-.15,y,1.8),.035,'blue')
        rod('upper framework',(-.15,y,1.8),(.8,y,1.28),.035,'blue')
    cyl('upper wheel',(.53,0,1.55),.28,.9,'dark','Y',16)
    cyl('upper wheel hub',(.53,-.47,1.55),.17,.04,'blue','Y',12)

def pico():
    cube('breadboard',(0,0,0),(3,1.62,.18),'white',.04)
    # Stud pattern, dark spots set into top; intentionally restrained mesh complexity.
    for x in [i*.18 for i in range(-7,8)]:
        for y in (-.62,-.43,-.24,.24,.43,.62): cyl('socket',(x,y,.095),.017,.01,'edge',verts=6)
    for y in (-.72,.72): cube('power rail',(0,y,.1),(2.8,.012,.008),'wire_red' if y<0 else 'wire_blue')
    cube('Pico PCB',(-.65,0,.16),(1.15,.43,.08),'board',.02)
    cube('processor',(-.55,0,.215),(.25,.24,.04),'dark',.01)
    cube('USB connector',(-1.15,0,.23),(.15,.23,.07),'metal',.01)
    for x in [i*.13-.97 for i in range(7)]:
        for y in (-.18,.18): cube('header pin',(x,y,.22),(.035,.035,.06),'yellow')
    cube('display PCB',(.58,-.38,.16),(.73,.58,.08),'blue',.015)
    cube('OLED bezel',(.58,-.38,.22),(.60,.43,.06),'dark',.015)
    cube('OLED glass',(.58,-.38,.255),(.49,.32,.012),'screen')
    for y,w in [(-.46,.36),(-.38,.28),(-.30,.2)]: cube('display trace',(.53,y,.265),(w,.018,.006),'glow')
    cube('sensor PCB',(.42,.46,.16),(.5,.36,.08),'blue',.01)
    cube('sensor IC',(.42,.46,.22),(.16,.14,.05),'dark')
    cyl('capacitor',(-.9,.52,.31),.15,.4,'dark',verts=16)
    cyl('capacitor top',(-.9,.52,.52),.13,.012,'metal',verts=16)
    cube('switch body',(1.13,.46,.16),(.28,.28,.1),'dark',.01)
    cube('switch toggle',(1.13,.46,.27),(.09,.1,.15),'metal',.015)
    for name,pts,color in [
      ('wire1',[(-.4,-.25,.22),(-.25,-.28,.46),(.25,-.45,.46),(.32,-.45,.22)],'wire_red'),
      ('wire2',[(-.32,.24,.22),(-.2,.35,.5),(.15,.55,.5),(.2,.55,.22)],'wire_blue'),
      ('wire3',[(-.76,.24,.22),(-.65,.65,.39),(-.39,.72,.39),(-.35,.66,.15)],'wire_yellow'),
      ('wire4',[(.68,.46,.22),(.83,.48,.45),(1.02,.46,.45),(1.04,.46,.22)],'green')]: wire(name,pts,color,.019)

def export(name):
    verts=[]; faces=[]; palette=[]
    for o in bpy.context.scene.objects:
        if o.type!='MESH': continue
        offset=len(verts); matrix=o.matrix_world
        # Blender Z is up; viewer Y is up. Center and scale for consistent viewing.
        for v in o.data.vertices:
            p=matrix @ v.co; verts.append([round(p.x,3),round(p.z-(.65 if name=='aries' else .08),3),round(p.y,3)])
        color=COLORS[o.data.materials[0].name] if o.data.materials else '#cccccc'
        if color not in palette: palette.append(color)
        ci=palette.index(color)
        for p in o.data.polygons:
            n=(o.matrix_world.to_3x3() @ p.normal).normalized()
            shade=round(max(.58,min(1,.78+.16*n.z+.08*n.x)),2)
            faces.append([*[offset+i for i in p.vertices],ci,shade])
    result={'version':1,'vertices':verts,'palette':palette,'faces':faces}
    path=OUT/(name+'.json'); path.write_text(json.dumps(result,separators=(',',':')),encoding='utf-8')
    print(name, len(verts),'vertices',len(faces),'faces',path.stat().st_size,'bytes')

for name,fn in [('aries',aries),('pico',pico)]:
    clear(); fn(); bpy.context.view_layer.update(); export(name)
